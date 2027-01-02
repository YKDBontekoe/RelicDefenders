import { DeckComparison } from './deckComparison';
import { me, selectedHero, display, inventoryItem, go, openCores, act, ask, working } from '../store';
import { useScene, Shell, HeroChoice, Panel, Tabs, Button, GearDetails } from './common';
import { useState } from 'preact/hooks';
import {
  gearHero,
  inventoryFilters,
  inventoryKey,
  recentGear,
  storageWarning,
  visibleGear,
  type RecentScope,
} from './builds/filter';
import { readPreference, writePreference } from '../preferences';
import { GearBrowser, Favourite } from './builds/browser';
import { type Gear, slots, fits, sets, setCounts, formatStats } from '../../../packages/progression';
import { visitService } from '../play/visits';
import { Training, NoItems } from './buildsCommon';
import { ShoppingBag, Vault, Hammer, Gem } from 'lucide-preact';
import { ClearOut } from './economy/clear';
import { takeResource } from './economy/links';
import { Resources } from './resources';
import { LootOptions } from './builds/rules';
import { Loadouts } from './builds/loadouts';
import { battlefield, classes, defenses } from '../../../packages/content';
import { DragPreview, useGearDrag } from './builds/gearDrag';
import { Equipped } from './builds/equipment';
import { HeroStats } from './builds/stats';
import { GearChanges } from './builds/compare';
import { compareTarget } from '../play/pickups';
import './builds.css';
import './openScreen.css';

export { Runes, Pets } from './buildsCompanions';
export { Skills } from './buildsSkills';

function useInventory() {
  const p = me(),
    h = selectedHero(p);
  useScene({ mode: 'hero', hero: { ...display(p, h), pet: undefined } });
  const [highlight] = useState(takeResource);
  const [left, setLeft] = useState(highlight ? 4 : 0),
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
        : g && (compareTarget(p, h, g)?.slot ?? -1);
  const pick = (id: string, slot = -1) => {
    inventoryItem.value = id;
    if (right !== 2) setRight(0);
    slotSelect(slot);
  };
  const [picked, select] = useState<{ item?: Gear; hero: string }>();
  const choose = (id: string, slot?: number) => {
    select({ item: p.items.find((item) => item.id === id), hero: h.id });
    pick(id, slot);
  };
  const service = (screen: 'forge' | 'runes') => {
    if (g) inventoryItem.value = g.id;
    if (screen === 'forge') visitService('forge');
    else go(screen);
  };
  function equip(g: Gear, slot: number, remove: boolean) {
    select(undefined);
    if (g.location === 'escrow' || working.peek()) return;
    pick(g.id, slot);
    const held = gearHero(p, g);
    const transfer = held && held !== h;
    const action = () =>
      void act(
        { type: 'equip', hero: h.id, slot, item: remove ? null : g.id },
        remove ? 'Item moved to storage' : 'Item equipped',
      );
    const bind = !g.bound && [5, 6].includes(g.tier);
    if (!remove && (transfer || bind))
      ask(
        'Equip ' + g.name + '?',
        [
          transfer ? 'Remove this item from ' + held.name + '.' : '',
          bind ? 'This item will permanently bind to you.' : '',
        ].join(' '),
        'Confirm',
        action,
      );
    else action();
  }
  return {
    p,
    h,
    g,
    highlight,
    setLeft: (next: number) => {
      select(undefined);
      setLeft(next);
    },
    left,
    choose,
    selected: picked?.hero === h.id && picked.item === g ? g : undefined,
    pick,
    right,
    setRight,
    held,
    slot,
    slotSelect,
    choices,
    equip,
    service,
  };
}
function Inspector({
  p,
  h,
  g,
  right,
  setRight,
  held,
  slot,
  slotSelect,
  choices,
  service,
}: ReturnType<typeof useInventory>) {
  return (
    <Panel class="buildSide">
      <Tabs value={right} onChange={setRight} tabs={['Item', 'Advanced stats', 'Compare deck']} />
      {right === 2 && g ? (
        <div class="scroll grow" key={g.id}>
          <DeckComparison p={p} gear={g} />
        </div>
      ) : right === 1 ? (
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
            <GearDetails g={g} large>
              <GearChanges p={p} h={h} g={g} slot={slot} />
            </GearDetails>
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
          </div>
          {g.location !== 'escrow' && (
            <>
              {choices.length > 1 && held !== h && (
                <select
                  aria-label="Compare slot"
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
              <small>
                {held === h
                  ? 'Drag to storage or select the worn slot twice to remove.'
                  : 'Drag to a matching slot or select the item, then the slot.'}
              </small>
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
  );
}
const InventoryTools = () => (
  <>
    <HeroChoice />
    <Button title="Defense cores" onClick={() => openCores()}>
      <Gem />
      Defense cores
    </Button>
    <Training />
  </>
);
export function Inventory() {
  const model = useInventory();
  const { p, h, g, setLeft, left, pick } = model;
  const last = p.records[0];
  const [clearing, setClearing] = useState(false);
  const browsing = !clearing && left <= 1;
  const drag = useGearDrag(p, h, browsing, model.equip);
  const sourceKey = inventoryKey(p, 'source');
  const [scope, setScope] = useState<RecentScope>(() =>
    last && readPreference(sourceKey) === 'mission' ? 'mission' : 'latest',
  );
  const recent = left === 1 ? scope : undefined;
  const openTab = (next: number, source = scope) => {
    if (next === 1) {
      const filters = inventoryFilters(readPreference(inventoryKey(p, source)));
      const items = visibleGear(p, { ...filters, forge: false, recent: source });
      if (items.length && !items.includes(g)) pick(items[0].id);
      if (scope !== source) writePreference(sourceKey, source);
      setScope(source);
    }
    setLeft(next);
  };
  const warning = storageWarning(p);
  return (
    <Shell
      title="Inventory"
      panes={['Storage', 'Inspect gear']}
      gallery
      class="buildScreen openScreen"
      tools={<InventoryTools />}
    >
      <Panel class={browsing ? 'buildRail gearStorage' : 'buildRail'}>
        {!clearing && (
          <div class="inventoryTabs">
            <Tabs
              value={left}
              onChange={openTab}
              tabs={['Equipment', 'Recent', 'Loadouts', 'Loot rules', 'Resources']}
            />
          </div>
        )}
        {clearing ? (
          <ClearOut
            gear={recent ? recentGear(p, recent) : undefined}
            close={() => setClearing(false)}
            inspect={(item) => pick(item.id)}
          />
        ) : left <= 1 ? (
          <>
            {warning && (
              <small role="status" class="warn">
                {warning}
              </small>
            )}
            {recent && (
              <select
                aria-label="Recently acquired"
                value={scope}
                onChange={(e) => openTab(1, e.currentTarget.value === 'mission' ? 'mission' : 'latest')}
              >
                <option value="latest">Latest 20 · All sources</option>
                <option value="mission" disabled={!last}>
                  Last mission ·{' '}
                  {last ? (battlefield(last.map, last.mode)?.name ?? 'Gear') : 'No missions yet'}
                </option>
              </select>
            )}
            <GearBrowser
              key={inventoryKey(p, recent)}
              recent={recent}
              drag={drag}
              p={p}
              hero={h}
              selected={g}
              change={model.choose}
            />
            <div class="row inventoryTools">
              <Button class="grow" onClick={() => setClearing(true)}>
                Clear out gear
              </Button>
              <Button onClick={() => visitService('market')}>
                <ShoppingBag />
                Marketplace
              </Button>
            </div>
          </>
        ) : left === 2 ? (
          <Loadouts key={h.id} hero={h} />
        ) : left === 3 ? (
          <LootOptions />
        ) : (
          <Resources highlight={model.highlight} />
        )}
      </Panel>
      <div class="heroFit grow">
        <div class="heroBuildTitle">
          <h2>{h.name}</h2>
          <small>
            {classes[h.classId].name} · Lv. {h.level}
          </small>
        </div>
        <Equipped
          drag={drag}
          h={h}
          p={p}
          pick={model.choose}
          selected={browsing ? model.selected : undefined}
          equip={model.equip}
        />
        <small class="rotateBuild">Drag to rotate</small>
      </div>
      <Inspector {...model} />
      <DragPreview drag={drag} />
    </Shell>
  );
}
export { Forge } from './builds/forge';
