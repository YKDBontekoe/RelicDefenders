import { me, selectedHero, display, inventoryItem, go, act, ask, working } from '../store';
import { useScene, Shell, HeroChoice, Panel, Tabs, Button, GearDetails } from './common';
import { useState } from 'preact/hooks';
import { gearHero } from './builds/filter';
import { GearBrowser, Favourite } from './builds/browser';
import { slots, fits, sets, setCounts, formatStats, overflowLock } from '../../../packages/progression';
import { visitService } from '../play/visits';
import { Training, NoItems } from './buildsCommon';
import { ShoppingBag, Vault, Hammer, Gem } from 'lucide-preact';
import { ClearOut } from './economy/clear';
import { takeResource } from './economy/links';
import { Resources } from './resources';
import { LootOptions } from './builds/rules';
import { Loadouts } from './builds/loadouts';
import { classes, defenses } from '../../../packages/content';
import { Equipped } from './builds/equipment';
import { HeroStats, Comparison } from './builds/stats';
import './builds.css';

export { Runes, Pets } from './buildsCompanions';
export { Skills } from './buildsSkills';

function useInventory() {
  const p = me(),
    h = selectedHero(p);
  useScene({ mode: 'hero', hero: { ...display(p, h), pet: undefined } });
  const [highlight] = useState(takeResource);
  const [left, setLeft] = useState(highlight ? 3 : 0),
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
  return {
    p,
    h,
    g,
    highlight,
    setLeft,
    left,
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
  equip,
  service,
}: ReturnType<typeof useInventory>) {
  return (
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
  );
}
export function Inventory() {
  const model = useInventory();
  const { p, h, g, setLeft, left, pick } = model;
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
        {left !== 4 && (
          <div class="inventoryTabs">
            <Tabs
              value={left}
              onChange={setLeft}
              tabs={['Equipment', 'Loadouts', 'Loot rules', 'Resources']}
            />
          </div>
        )}
        {left === 0 ? (
          <>
            {overflowLock(p) && <small class="warn">{overflowLock(p)}</small>}
            <GearBrowser p={p} selected={g} change={pick} />
            <div class="row inventoryTools">
              <Button class="grow" onClick={() => setLeft(4)}>
                Clear out gear
              </Button>
              <Button onClick={() => visitService('market')}>
                <ShoppingBag />
                Marketplace
              </Button>
            </div>
          </>
        ) : left === 1 ? (
          <Loadouts key={h.id} hero={h} />
        ) : left === 2 ? (
          <LootOptions />
        ) : left === 3 ? (
          <Resources highlight={model.highlight} />
        ) : (
          <ClearOut close={() => setLeft(0)} inspect={(g) => pick(g.id)} />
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
      <Inspector {...model} />
    </Shell>
  );
}
export { Forge } from './builds/forge';
