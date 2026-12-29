import { SlotId } from '../../../packages/progression/catalog';
import { visitService } from '../play/visits';
import { useState } from 'preact/hooks';
import {
  Check,
  CirclePlus,
  Filter,
  Gem,
  Hammer,
  LockKeyhole,
  Package,
  ShoppingBag,
  Trash2,
  UnlockKeyhole,
  Vault,
} from 'lucide-preact';
import { classes, defenses, elements, weapons } from '../../../packages/content';
import {
  acceptsEffect,
  addStats,
  affixText,
  armorSkins,
  bagSpace,
  buildHero,
  canPay,
  capacity,
  effects,
  fits,
  formatCost,
  formatStats,
  prestigePreview,
  previewCraft,
  proficiency,
  quality,
  recipes,
  regions,
  rollQuality,
  setCounts,
  setEquipment,
  sets,
  skillCost,
  skillPreview,
  slotNames,
  slots,
  statNames,
  tiers,
  ordinaryEffect,
  weaponSkins,
  type CraftAction,
  type CraftOperation,
  type Gear,
  type Hero,
  type Profile,
} from '../../../packages/progression';
import type { Stat, Stats } from '../../../packages/sim/types';
import {
  act,
  ask,
  display,
  go,
  inventoryItem,
  storageFilter,
  me,
  selectedHero,
  toast,
  working,
} from '../store';
import {
  Art,
  Button,
  GearDetails,
  CostLine,
  Head,
  HeroChoice,
  IconButton,
  ItemArt,
  Panel,
  Rule,
  Shell,
  Tabs,
  fmt,
  useScene,
} from './common';
import './builds.css';

export { Runes, Pets } from './buildsCompanions';
export { Skills } from './buildsSkills';

import { Training, SearchFilter, NoItems, GearRow, loadoutWarning, useSource } from './buildsCommon';
function gearHero(p: Profile, g: Gear) {
  return p.heroes.find((hero) => hero.gear.includes(g.id));
}
function Favourite({ item }: { item: Gear }) {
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
function GearBrowser({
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
  const values = p.items
    .filter((i) => {
      if (forge && i.location === 'escrow') return false;
      if (
        (location === 1 && i.location !== 'bag') ||
        (location === 2 && i.location !== 'equipped') ||
        (location === 3 && i.location !== 'vault') ||
        (location === 4 && !['season', 'overflow'].includes(i.location)) ||
        (location === 5 && !i.favorite)
      )
        return false;
      if ((type !== -1 && !fits(i, type)) || (tier !== -1 && tier !== i.tier)) return false;
      return [
        i.name,
        i.weapon >= 0 ? weapons[i.weapon].name : '',
        slotNames[i.slot],
        elements[i.element].name,
        tiers[i.tier].name,
        i.location,
        gearHero(p, i)?.name ?? '',
        ...i.affixes.map((a) => statNames[a.stat]),
        ...i.effects.map((e) => effects[e].name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    })
    .reverse();
  if (sort)
    values.sort((a, b) =>
      sort === 1
        ? b.tier - a.tier
        : sort === 2
          ? b.level - a.level
          : sort === 3
            ? rollQuality(b) - rollQuality(a)
            : a.name.localeCompare(b.name),
    );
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
            {[0, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12].map((i) => (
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
            <button
              key={g.id}
              type="button"
              class="bagSlot"
              data-open-pane="1"
              aria-label={g.name + ' · Lv. ' + g.level}
              title={g.name + ' · ' + g.location}
              aria-pressed={selected?.id === g.id}
              onClick={() => change(g.id)}
            >
              <ItemArt gear={g} />
              <span class="gearLevel">{g.level}</span>
              {g.favorite ? (
                <LockKeyhole />
              ) : g.location === 'equipped' ? (
                <Check />
              ) : g.location === 'vault' ? (
                <Vault />
              ) : g.location === 'escrow' ? (
                <ShoppingBag />
              ) : null}
            </button>
          ))}
        </div>
      )}
      <small>
        {values.length} {values.length === 1 ? 'item' : 'items'} ·{' '}
        {forge ? 'Stars show protected gear.' : 'Check marks show equipped gear.'}
      </small>
    </>
  );
}
function Loadouts({ hero: h }: { hero: Hero }) {
  const [name, edit] = useState('');
  const reserved = new Set(
    me()
      .items.filter((g) => g.location === 'escrow')
      .map((g) => g.id),
  );
  const save = (i: number) =>
    void act(
      { type: 'loadout', op: 'save', hero: h.id, index: i, name: name.trim() || undefined },
      'Loadout saved',
    ).then((v) => {
      if (v) edit('');
    });
  return (
    <div class="scroll stack grow">
      <p>
        Save gear, companion, defenses, abilities and skills for {h.name}. Applying a loadout moves its
        equipment from other heroes.
      </p>
      <input
        type="text"
        placeholder="Loadout name"
        aria-label="Loadout name"
        value={name}
        onInput={(e) => edit(e.currentTarget.value)}
        maxLength={24}
      />
      <Button
        accent="teal"
        disabled={h.loadouts.length >= 8 || working.value}
        onClick={() => save(h.loadouts.length)}
      >
        <CirclePlus />
        Save current build
      </Button>
      {h.loadouts.map((l, i) => {
        const issue = l.gear.some((id) => id && reserved.has(id))
          ? 'An item in this loadout is reserved for a listing or a trade.'
          : skillPreview({ ...h, skills: l.skills }, l.skills);
        return (
          <div class="buildBand stack" key={i}>
            <Head
              extra={
                <IconButton
                  title="Delete loadout"
                  onClick={() =>
                    ask(
                      'Delete ' + l.name + '?',
                      'Your items and skills will remain unchanged.',
                      'Delete',
                      () => void act({ type: 'loadout', hero: h.id, op: 'delete', index: i }),
                    )
                  }
                >
                  <Trash2 />
                </IconButton>
              }
            >
              {l.name}
            </Head>
            <small>
              {l.gear.filter(Boolean).length} equipped · {skillCost(l.skills)} points
            </small>
            <div class="row">
              {l.defenses.map((n) => (
                <Art sheet="defenses" n={n} title={defenses[n].name} />
              ))}
            </div>
            {issue && <small class="warn">{issue}</small>}
            <div class="row wrap">
              <Button
                class="grow"
                accent="teal"
                disabled={!!issue || working.value}
                onClick={() =>
                  ask(
                    'Equip ' + l.name + '?',
                    'Apply these skills, move the saved equipment and companion, and replace this hero’s active tools.',
                    'Apply',
                    () => void act({ type: 'loadout', hero: h.id, op: 'apply', index: i }, 'Loadout applied'),
                  )
                }
              >
                Apply
              </Button>
              <Button
                onClick={() =>
                  ask('Replace ' + l.name + '?', 'Save the current build in this slot.', 'Replace', () =>
                    save(i),
                  )
                }
              >
                Overwrite
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
function LootOptions() {
  const p = me();
  return (
    <div class="scroll grow stack">
      <Head>Pickup rules</Head>
      <label class="inputStack">
        Collect nearby items
        <select
          value={p.pickup}
          onChange={(e) => void act({ type: 'options', pickup: +e.currentTarget.value })}
        >
          {tiers.map((t, i) => (
            <option value={i}>{i === 0 ? 'All rarities' : t.name + ' and up'}</option>
          ))}
          <option value={8}>Only by hand</option>
        </select>
      </label>
      <label class="inputStack">
        Salvage automatically
        <select
          value={p.salvage}
          onChange={(e) => {
            const value = +e.currentTarget.value;
            if (value < 0) void act({ type: 'options', salvage: -1 });
            else
              ask(
                'Salvage incoming gear?',
                'New ' +
                  tiers[value].name +
                  ' and lower items become materials when secured. Unique items are protected.',
                'Enable',
                () => void act({ type: 'options', salvage: value }),
              );
          }}
        >
          <option value={-1}>Off</option>
          {tiers.slice(0, 4).map((t, i) => (
            <option value={i}>{t.name} and lower</option>
          ))}
        </select>
      </label>
      <label class="inputStack">
        Target a slot
        <select
          value={p.target}
          onChange={(e) =>
            void act({ type: 'options', target: +e.currentTarget.value }, 'Loot target updated')
          }
        >
          <option value={-1}>No preference</option>
          {[0, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12].map((i) => (
            <option value={i}>{slotNames[i]}</option>
          ))}
        </select>
      </label>
      <p>55% of ordinary rolls use your chosen slot. Remaining drops can still match.</p>
      <p>
        Secured valuables that miss your bag go to overflow storage. At-risk items follow the mission’s
        banking rules.
      </p>
      <Head>Regional materials</Head>
      {regions.map((name, i) => (
        <div class="row between">
          <span>{name}</span>
          <b class="honey">{fmt(p.materials[i])}</b>
        </div>
      ))}
    </div>
  );
}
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
function HeroStats({ h, p }: { h: Hero; p: Profile }) {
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
function Comparison({ p, h, g, slot }: { p: Profile; h: Hero; g: Gear; slot: number }) {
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
const compactSlot: Record<string, string> = {
  'Main hand': 'Main',
  'Off hand': 'Off',
  Necklace: 'Neck',
  'Left ring': 'Ring L',
  'Right ring': 'Ring R',
};
function Equipped({ h, p, pick }: { h: Hero; p: Profile; pick: (id: string, slot?: number) => void }) {
  return (
    <div class="gearRack">
      {[0, 8].map((start) => (
        <div class="rackColumn">
          {slots.slice(start, start + 8).map((name, i) => {
            const slot = start + i,
              g = p.items.find((item) => item.id === h.gear[slot]);
            const label = slot >= SlotId.RelicI ? defenses[h.defenses[slot - 12]].name : name;
            return (
              <button
                type="button"
                aria-label={label + (g ? ' · ' + g.name : ' · Empty')}
                title={label + (g ? ' · ' + g.name : ' · Find gear')}
                class="rackSlot"
                data-open-pane="1"
                aria-pressed={!!g && inventoryItem.value === g.id}
                onClick={(event) => {
                  if (g) pick(g.id);
                  else {
                    const candidate = p.items.find(
                      (i) => fits(i, slot) && i.location !== 'escrow' && i.location !== 'equipped',
                    );
                    if (candidate) pick(candidate.id, slot);
                    else {
                      event.stopPropagation();
                      toast(label + ' is empty. Choose a loot target or visit the Marketplace.');
                    }
                  }
                }}
              >
                {g ? (
                  <ItemArt gear={g} />
                ) : (
                  <>
                    <Art
                      sheet="equipment"
                      n={
                        slot < SlotId.Helm
                          ? weapons[classes[h.classId].weapons[slot]].icon
                          : [0, 0, 15, 16, 17, 18, 19, 20, 21, 21, 22, 23, 24, 24, 24, 24][slot]
                      }
                    />
                  </>
                )}
                <span data-short={compactSlot[name]}>{name}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
export function Inventory() {
  const p = me(),
    h = selectedHero(p);
  useScene({ mode: 'hero', hero: { ...display(p, h), pet: undefined } });
  const [left, setLeft] = useState(0),
    [right, setRight] = useState(0),
    [chooseSlot, slotSelect] = useState(-1);
  const g =
    p.items.find((i) => i.id === inventoryItem.value) ??
    p.items.find((i) => i.id === h.gear[0]) ??
    p.items[0];
  const held = g ? gearHero(p, g) : undefined;
  const choices = g ? slots.map((_, i) => i).filter((i) => fits(g, i)) : [];
  const slot =
    g && held === h
      ? h.gear.indexOf(g.id)
      : choices.includes(chooseSlot)
        ? chooseSlot
        : (choices.find((i) => !h.gear[i]) ?? choices[0]);
  const pick = (id: string, slot = -1) => {
    inventoryItem.value = id;
    setRight(0);
    slotSelect(slot);
  };
  const service = (screen: 'forge' | 'runes') => {
    if (g) inventoryItem.value = g.id;
    if (screen === 'forge') visitService('forge');
    else go(screen);
  };
  function equip() {
    if (!g) return;
    const remove = held === h;
    const action = () =>
      void act(
        { type: 'equip', hero: h.id, slot, item: remove ? null : g.id },
        remove ? 'Item moved to storage' : 'Item equipped',
      );
    const bind = !g.bound && [5, 6].includes(g.tier);
    if (!remove && (held || bind))
      ask(
        'Equip ' + g.name + '?',
        [
          held ? 'Remove this item from ' + held.name + '.' : '',
          bind ? 'This item will permanently bind to you.' : '',
        ].join(' '),
        'Equip',
        action,
      );
    else action();
  }
  return (
    <Shell
      title="Inventory"
      panes={['Storage', 'Inspect gear']}
      gallery
      class="buildScreen"
      tools={
        <>
          <HeroChoice />
          <Training />
        </>
      }
    >
      <Panel class="buildRail">
        <Tabs value={left} onChange={setLeft} tabs={['Equipment', 'Loadouts', 'Loot rules']} />
        {left === 0 ? (
          <>
            <GearBrowser p={p} selected={g} change={pick} />
            <Button onClick={() => visitService('market')}>
              <ShoppingBag />
              Marketplace
            </Button>
          </>
        ) : left === 1 ? (
          <Loadouts key={h.id} hero={h} />
        ) : (
          <LootOptions />
        )}
      </Panel>
      <div class="heroFit grow">
        <div class="heroBuildTitle">
          <h2>{h.name}</h2>
          <small>
            {classes[h.classId].name} · Lv. {h.level}
          </small>
        </div>
        <Equipped h={h} p={p} pick={pick} />
        <small class="rotateBuild">Drag to rotate</small>
      </div>
      <Panel class="buildSide">
        <Tabs value={right} onChange={setRight} tabs={['Item', 'Advanced stats']} />
        {right === 1 ? (
          <div class="scroll stack grow">
            <HeroStats h={h} p={p} />
          </div>
        ) : g ? (
          <>
            <div class="scroll stack grow itemInspector" key={g.id}>
              <div class="row between">
                <small>
                  {held
                    ? 'Equipped by ' + held.name
                    : g.location === 'escrow'
                      ? 'Reserved for trade'
                      : g.location === 'season'
                        ? 'Season inbox'
                        : g.location.toUpperCase()}
                </small>
                <Favourite item={g} />
              </div>
              <GearDetails g={g} />
              {g.set >= 0 && (
                <details>
                  <summary>Set effects</summary>
                  {sets[g.set].bonuses.map((b, i) => (
                    <p class={setCounts(p, h)[g.set] >= 2 * (i + 1) ? 'leaf' : ''}>
                      {2 * (i + 1)} · {formatStats(b)}
                    </p>
                  ))}
                </details>
              )}
              <Comparison p={p} h={h} g={g} slot={slot} />
            </div>
            {g.location !== 'escrow' && (
              <>
                {choices.length > 1 && held !== h && (
                  <select
                    aria-label="Equip to slot"
                    value={slot}
                    onChange={(e) => slotSelect(+e.currentTarget.value)}
                  >
                    {choices.map((i) => (
                      <option value={i}>
                        {slots[i]} ·{' '}
                        {i >= 12
                          ? defenses[h.defenses[i - 12]].name
                          : (p.items.find((item) => item.id === h.gear[i])?.name ?? 'Empty')}
                      </option>
                    ))}
                  </select>
                )}
                <div class="row">
                  <Button class="grow" accent="gold" disabled={working.value} onClick={equip}>
                    {held === h ? 'Unequip' : 'Equip'}
                  </Button>
                  {!held && (
                    <Button
                      disabled={working.value}
                      onClick={() =>
                        void act(
                          { type: 'store', item: g.id, location: g.location === 'bag' ? 'vault' : 'bag' },
                          'Storage updated',
                        )
                      }
                    >
                      <Vault />
                      {g.location === 'bag' ? 'Store' : 'To bag'}
                    </Button>
                  )}
                </div>
                <div class="grid">
                  <Button onClick={() => service('forge')}>
                    <Hammer />
                    Forge
                  </Button>
                  <Button onClick={() => service('runes')}>
                    <Gem />
                    Sockets
                  </Button>
                </div>
              </>
            )}
          </>
        ) : (
          <NoItems title="No equipment">
            <Button onClick={() => visitService('market')}>Browse stock</Button>
          </NoItems>
        )}
      </Panel>
    </Shell>
  );
}
function ForgeAction({ p, g, op }: { p: Profile; g: Gear; op: CraftOperation }) {
  const [picked, choose] = useState(-1),
    [target, setTarget] = useState(-1),
    [sacrifice, offer] = useState('');
  const possible = p.items.filter(
    (i) =>
      i.slot === g.slot &&
      i.level > g.level &&
      !i.favorite &&
      !i.starter &&
      i.location !== 'equipped' &&
      i.location !== 'escrow',
  );
  const sources = p.effects.flatMap((count, id) =>
    count && acceptsEffect(g, id) && !g.effects.includes(id) ? [id] : [],
  );
  const replaceable = g.effects.flatMap((id, k) => (ordinaryEffect(id) ? [k] : []));
  const looks = g.slot === SlotId.MainHand ? weaponSkins.map((_, i) => i) : p.cosmetics;
  const names = g.slot === SlotId.MainHand ? weaponSkins : armorSkins;
  const options =
    op === 'imprint'
      ? sources
      : op === 'enchant'
        ? [1, 2, 3, 4].filter((i) => i !== g.element)
        : op === 'extract'
          ? replaceable
          : op === 'transmog'
            ? looks.filter((i) => i !== g.skin)
            : op === 'masterwork'
              ? g.affixes.map((_, i) => i)
              : [];
  const option = options.includes(picked) ? picked : options[0];
  const replace = replaceable.includes(target) ? target : replaceable[0];
  const other = possible.find((i) => i.id === sacrifice) ?? possible[0];
  const action: CraftAction = {
    type: 'craft',
    item: g.id,
    op,
    option,
    replace: op === 'imprint' ? replace : undefined,
    sacrifice: op === 'infuse' ? other?.id : undefined,
  };
  let preview: ReturnType<typeof previewCraft> | undefined,
    issue = '';
  try {
    preview = previewCraft(p, action);
  } catch (e) {
    issue = e instanceof Error ? e.message : 'Unavailable';
  }
  const name = recipes.find((r) => r.op === op)!.name;
  const execute = () => {
    if (!preview) return;
    const details = [
      preview.description,
      preview.cost.consume
        ? 'Consumes ' + p.items.find((i) => i.id === preview.cost.consume)?.name + '.'
        : '',
      loadoutWarning(preview.cost.consume),
      'Cost · ' + formatCost(preview.cost),
    ]
      .filter(Boolean)
      .join('\n');
    ask(name + ' ' + g.name + '?', details, name, () => void act(action, name + ' complete'));
  };
  const chooseFrom = (
    label: string,
    values: number[],
    value: number,
    apply: (i: number) => void,
    title: (i: number) => string,
  ) => (
    <label class="inputStack">
      {label}
      <select
        aria-label={label}
        disabled={!values.length}
        value={value ?? -1}
        onChange={(e) => apply(+e.currentTarget.value)}
      >
        {!values.length && <option value={-1}>None available</option>}
        {values.map((i) => (
          <option value={i}>{title(i)}</option>
        ))}
      </select>
    </label>
  );
  return (
    <div class="stack forgeAction">
      <Head extra={<small>{regions[g.region]}</small>}>{name}</Head>
      {op === 'enchant' && chooseFrom('New element', options, option, choose, (i) => elements[i].name)}
      {op === 'transmog' && chooseFrom('Appearance', options, option, choose, (i) => names[i])}
      {op === 'extract' &&
        chooseFrom('Effect to recover', options, option, choose, (i) => effects[g.effects[i]].name)}
      {op === 'imprint' && (
        <>
          {chooseFrom('Replace effect', replaceable, replace, setTarget, (i) => effects[g.effects[i]].name)}
          {chooseFrom(
            'Extracted effect',
            sources,
            option,
            choose,
            (i) => effects[i].name + ' × ' + p.effects[i],
          )}
          {option !== undefined ? (
            <small>{effects[option].description}</small>
          ) : (
            <p>Extract a compatible effect from other equipment to imprint it here.</p>
          )}
        </>
      )}
      {op === 'masterwork' &&
        chooseFrom(
          'Affix',
          options,
          option,
          choose,
          (i) => affixText(g.affixes[i]) + ' · ' + g.affixes[i].masterwork + '/3',
        )}
      {op === 'reforge' && (
        <small>Lock the values you want to keep on the item panel. Extra locks cost more.</small>
      )}
      {op === 'infuse' && (
        <>
          <label class="inputStack">
            Sacrifice a higher-level item
            <select value={other?.id ?? ''} disabled={!other} onChange={(e) => offer(e.currentTarget.value)}>
              {!other && <option value="">No eligible gear</option>}
              {possible.map((item) => (
                <option value={item.id}>
                  {item.name} · Lv. {item.level}
                </option>
              ))}
            </select>
          </label>
          {other && (
            <>
              <GearDetails g={other} compact />
              {(other.bound || other.unique >= 0 || other.tier === 7) && (
                <strong class="warn">Using this sacrifice permanently binds the result.</strong>
              )}
            </>
          )}
        </>
      )}
      {preview ? (
        <>
          <p>{preview.description}</p>
          <CostLine cost={preview.cost} />
        </>
      ) : (
        <p class="warn">{issue}</p>
      )}
      <Button
        accent={['extract', 'salvage'].includes(op) ? 'red' : 'gold'}
        disabled={working.value || !preview || !canPay(p, preview.cost)}
        onClick={execute}
      >
        <Hammer />
        {name}
      </Button>
    </div>
  );
}
export function Forge() {
  const p = me(),
    entry = useSource();
  const items = p.items.filter((i) => i.location !== 'escrow');
  const g = items.find((i) => i.id === inventoryItem.value) ?? items[0];
  const [op, select] = useState<CraftOperation>(
    entry?.category === 'Recipes' ? recipes[entry.kind].op : 'upgrade',
  );
  return (
    <Shell
      title="Blacksmith"
      panes={g ? ['Gear', 'Affixes', 'Services'] : ['Gear']}
      class="dark buildScreen"
      tools={
        <>
          <Button onClick={() => go('inventory')}>
            <Package />
            Inventory
          </Button>
          <Button onClick={() => go('runes')}>
            <Gem />
            Rune Lab
          </Button>
        </>
      }
    >
      <div class="buildColumns">
        <Panel class="buildLibrary">
          <Head>Choose equipment</Head>
          <GearBrowser p={p} selected={g} change={(id) => (inventoryItem.value = id)} forge />
        </Panel>
        {g ? (
          <>
            <Panel>
              <Head extra={<Favourite item={g} />}>
                {gearHero(p, g)?.name ?? 'Storage'} · {g.location}
              </Head>
              <div class="scroll stack grow">
                <GearDetails g={g} />
                <Head>Affix locks</Head>
                {g.affixes.map((a, i) => (
                  <button
                    type="button"
                    class="buildItem"
                    aria-pressed={a.locked}
                    disabled={working.value}
                    onClick={() => void act({ type: 'lock', item: g.id, affix: i })}
                  >
                    {a.locked ? <LockKeyhole class="honey" /> : <UnlockKeyhole />}
                    <span class="grow">{affixText(a)}</span>
                    <small>{quality(a)}%</small>
                  </button>
                ))}
                <small>
                  Locked values stay fixed on a reforge. The item lock prevents all forge changes.
                </small>
              </div>
            </Panel>
            <Panel>
              <Head>Services</Head>
              <div class="scroll grow stack">
                <div class="grid forgeMenu">
                  {recipes.map((r) => (
                    <Button aria-pressed={r.op === op} onClick={() => select(r.op)}>
                      {r.name}
                    </Button>
                  ))}
                </div>
                <Rule />
                <ForgeAction key={g.id + op} p={p} g={g} op={op} />
              </div>
            </Panel>
          </>
        ) : (
          <NoItems title="No available gear">
            <Button onClick={() => visitService('market')}>Marketplace</Button>
          </NoItems>
        )}
      </div>
    </Shell>
  );
}
