import { SalvagePreview } from '../economy/salvage';
import {
  type Profile,
  type Gear,
  type CraftOperation,
  acceptsEffect,
  ordinaryEffect,
  weaponSkins,
  armorSkins,
  type CraftAction,
  previewCraft,
  recipes,
  formatCost,
  regions,
  effects,
  affixText,
  canPay,
  quality,
  economy,
  tiers,
} from '../../../../packages/progression';
import { useState } from 'preact/hooks';
import { SlotId } from '../../../../packages/progression/catalog';
import { loadoutWarning, useSource, NoItems } from '../buildsCommon';
import { ask, act, working, me, inventoryItem, go } from '../../store';
import { Head, GearDetails, CostLine, Button, Shell, Panel, Rule } from '../common';
import { elements, maps } from '../../../../packages/content';
import { Hammer, Package, Gem, LockKeyhole, UnlockKeyhole } from 'lucide-preact';
import { GearBrowser, Favourite } from './browser';
import { gearHero } from './filter';
import { visitService } from '../../play/visits';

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
function useCraft({ p, g, op }: { p: Profile; g: Gear; op: CraftOperation }) {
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
    confirmTier: op === 'salvage' && g.tier >= economy.storage.protectFrom ? g.tier : undefined,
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
      action.confirmTier !== undefined ? 'Permanently dismantle this ' + tiers[g.tier].name + ' item.' : '',
      preview.description,
      preview.cost.consume
        ? 'Consumes ' + p.items.find((i) => i.id === preview.cost.consume)?.name + '.'
        : '',
      loadoutWarning(preview.cost.consume),
      op === 'salvage' ? '' : 'Cost · ' + formatCost(preview.cost),
    ]
      .filter(Boolean)
      .join('\n');
    ask(name + ' ' + g.name + '?', details, name, () => void act(action, name + ' complete'));
  };
  return {
    possible,
    sources,
    replaceable,
    names,
    options,
    option,
    replace,
    other,
    preview,
    issue,
    name,
    execute,
    choose,
    setTarget,
    offer,
  };
}
function ForgeAction({ p, g, op }: { p: Profile; g: Gear; op: CraftOperation }) {
  const {
    possible,
    sources,
    replaceable,
    names,
    options,
    option,
    replace,
    other,
    preview,
    issue,
    name,
    execute,
    choose,
    setTarget,
    offer,
  } = useCraft({ p, g, op });
  const warning = op === 'salvage' && preview ? loadoutWarning(g.id) : '';
  return (
    <div class="stack forgeAction">
      <Head>{name}</Head>
      <small>
        {regions[g.region]} · {maps[g.region].name}
      </small>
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
          {op === 'salvage' ? (
            <>
              <b class="honey">Salvage preview</b>
              <SalvagePreview p={p} items={[g]} />
              {warning && <small class="warn">{warning}</small>}
            </>
          ) : (
            <p>{preview.description}</p>
          )}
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
const groups: [string, [CraftOperation, string][]][] = [
  [
    'Power',
    [
      ['upgrade', 'Raise the item level.'],
      ['ascend', 'Raise rarity and keep your rolls.'],
      ['infuse', 'Take the level of a donor item.'],
      ['masterwork', 'Strengthen a bonus and bind the item.'],
    ],
  ],
  [
    'Bonuses',
    [
      ['reforge', 'Reroll unlocked bonuses.'],
      ['enchant', 'Change the innate element.'],
      ['unlock', 'Open a rune socket.'],
      ['imprint', 'Apply a stored effect.'],
    ],
  ],
  ['Appearance', [['transmog', 'Change the look and keep the stats.']]],
  [
    'Recycle',
    [
      ['extract', 'Dismantle gear to save an effect.'],
      ['salvage', 'Dismantle gear for crafting supplies.'],
    ],
  ],
];

function Services({ op, select }: { op: CraftOperation; select: (next: CraftOperation) => void }) {
  return (
    <div class="forgeMenu stack">
      {groups.map(([group, services]) => (
        <div class="stack tight">
          <div class="kicker">{group}</div>
          {services.map(([value, help]) => {
            const { name } = recipes.find((r) => r.op === value)!;
            return (
              <Button
                aria-label={name}
                aria-pressed={value === op}
                onClick={(e) => {
                  select(value);
                  e.currentTarget.closest('.scroll')?.scrollTo(0, 0);
                }}
              >
                <b>{name}</b>
                <small>{help}</small>
              </Button>
            );
          })}
        </div>
      ))}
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
                <ForgeAction key={g.id + op} p={p} g={g} op={op} />
                <Rule />
                <Services op={op} select={select} />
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
