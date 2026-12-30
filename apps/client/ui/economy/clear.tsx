import { SalvagePreview } from './salvage';
import { useState } from 'preact/hooks';
import { Check, ChevronLeft, Coins, Hammer } from 'lucide-preact';
import {
  type Gear,
  type Profile,
  type Action,
  economy,
  regions,
  tiers,
  offerPrice,
  saleBlock,
  protectedGear,
  possibleUpgrade,
  rollQuality,
  salvageTotal,
} from '../../../../packages/progression';
import { me, inventoryItem, act, ask, working, snap, pocket } from '../../store';
import { leave } from '../../net';
import { Button, Head, ItemArt, fmt, IconButton } from '../common';
import { openStall } from './links';

const { batch, protectFrom } = economy.storage;
type Props = {
  gear?: Gear[];
  close?: () => void;
  atMira?: boolean;
  carried?: string[];
  inspect?: (g: Gear) => void;
};
function returns(items: Gear[], selling: boolean) {
  if (selling) return fmt(items.reduce((sum, g) => sum + offerPrice(g), 0)) + ' Gold';
  const { essence, crystals, materials } = salvageTotal(items);
  return [
    fmt(essence) + ' Essence',
    crystals ? fmt(crystals) + ' Rift Crystals' : '',
    ...Object.entries(materials).map(([id, q]) => fmt(q) + ' ' + regions[+id]),
  ]
    .filter(Boolean)
    .join(' · ');
}
function request(p: Profile, items: Gear[], selling: boolean): Action {
  const high = items.find((g) => g.tier >= protectFrom);
  const keys = items.map((g) => g.id);
  if (selling) return { type: 'sell', items: keys, revision: p.revision, confirmTier: high?.tier };
  if (high) return { type: 'craft', item: high.id, op: 'salvage', confirmTier: high.tier };
  return { type: 'salvage', items: keys, revision: p.revision };
}
function carry(items: Gear[]) {
  const visit = () => openStall({ section: 'Sell', items: items.map((i) => i.id) });
  const phase = snap.peek()?.phase;
  if (!phase || phase === 'fortress') visit();
  else if (['defeat', 'victory', 'extracted'].includes(phase))
    ask(
      'Leave for Mira’s stall?',
      'You will leave this party and take the selection to your own headquarters. Review it there before selling.',
      'Leave and visit Mira',
      () => void leave().then(visit),
    );
  else
    ask(
      'Visit Mira after this battle',
      'Only Mira can buy gear. Finish the mission, then open Clear out gear on your report.',
      'Understood',
      () => {},
    );
}
function useSorting({ atMira, carried, gear, inspect }: Props) {
  const p = me();
  const [selling, change] = useState(!!atMira);
  const [tier, filter] = useState(-1);
  const [ids, pick] = useState(carried ?? []);
  const atStall = atMira || pocket.value?.talkingTo === 9;
  const list = (gear ?? p.items)
    .filter((g) => tier < 0 || g.tier === tier)
    .map((g) => ({
      g,
      reason: selling ? saleBlock(p, g) : protectedGear(p, g),
      upgrade: possibleUpgrade(p, g),
    }));
  const items = list.filter(({ g, reason }) => !reason && ids.includes(g.id)).map(({ g }) => g);
  const high = items.find((i) => i.tier >= protectFrom);
  const eligible = list.filter(({ g, reason, upgrade }) => !reason && !upgrade && g.tier < protectFrom);
  const toggle = (g: Gear) => {
    inspect?.(g);
    if (ids.includes(g.id)) pick(ids.filter((id) => id !== g.id));
    else if (g.tier >= protectFrom || high) pick([g.id]);
    else if (items.length < batch) pick([...ids, g.id]);
  };
  const submit = () => {
    if (!items.length) return;
    if (selling && !atStall) {
      carry(items);
      return;
    }
    const action = request(p, items, selling);
    const count = items.length;
    const label = selling ? 'Sell' : 'Salvage';
    const subject = high
      ? tiers[high.tier].name + ' ' + high.name
      : count + (count === 1 ? ' item' : ' items');
    const warning = items.some((i) => possibleUpgrade(p, i)) ? 'This includes a possible upgrade. ' : '';
    ask(
      label + ' ' + subject + '?',
      warning + 'This permanently removes the selected gear. You receive ' + returns(items, selling) + '.',
      label,
      () => {
        void act(action, selling ? 'Gear sold' : 'Gear salvaged').then((next) => {
          if (next) {
            pick([]);
            if (items.some((i) => i.id === inventoryItem.peek())) inventoryItem.value = '';
          }
        });
      },
    );
  };
  return { items, selling, atStall, tier, ids, high, eligible, list, toggle, submit, pick, filter, change };
}
type Model = ReturnType<typeof useSorting>;
function Choices({ list, items, ids, high, toggle, selling }: Model) {
  return (
    <div class="scroll grow stack tight clearList">
      {list.length === 0 && <p>No gear matches this rarity.</p>}
      {list.map(({ g, reason, upgrade }) => {
        const active = ids.includes(g.id);
        const single = g.tier >= protectFrom;
        const full = !high && !single && !active && items.length >= batch;
        return (
          <button
            type="button"
            class="clearRow"
            key={g.id}
            aria-pressed={active}
            disabled={!!reason || full}
            onClick={() => toggle(g)}
          >
            <ItemArt gear={g} size={38} />
            <span class="grow">
              <b style={{ color: tiers[g.tier].color }}>{g.name}</b>
              <small>
                {tiers[g.tier].name} · Lv. {g.level} · {rollQuality(g)}% · {g.location}
              </small>
              {reason ? (
                <small class="warn">{reason}</small>
              ) : (
                <>
                  {upgrade && <small class="leaf">Possible upgrade</small>}
                  <small>
                    {single ? 'One at a time · ' : ''}
                    {returns([g], selling)}
                  </small>
                </>
              )}
            </span>
            {!reason && <span class="tick">{active && <Check />}</span>}
          </button>
        );
      })}
    </div>
  );
}
export function ClearOut(props: Props) {
  const model = useSorting(props);
  const { items, selling, tier, eligible, submit, pick, filter, change, atStall, high } = model;
  const select = (value: boolean) => {
    change(value);
    pick([]);
  };
  return (
    <>
      <Head
        extra={
          props.close && (
            <IconButton title="Back to gear" onClick={props.close}>
              <ChevronLeft />
            </IconButton>
          )
        }
      >
        {props.atMira ? 'Sell to Mira' : 'Clear out gear'}
      </Head>
      {!props.atMira && (
        <div class="row">
          <Button class="grow" aria-pressed={selling} onClick={() => select(true)}>
            <Coins />
            Sell
          </Button>
          <Button class="grow" aria-pressed={!selling} onClick={() => select(false)}>
            <Hammer />
            Salvage
          </Button>
        </div>
      )}
      <div class="row clearFilter">
        <select
          aria-label="Clear by rarity"
          value={tier}
          onChange={(e) => {
            filter(+e.currentTarget.value);
            pick([]);
          }}
        >
          <option value={-1}>All rarities</option>
          {tiers.map((t, i) => (
            <option value={i}>{t.name}</option>
          ))}
        </select>
        <Button
          disabled={!items.length && !eligible.length}
          onClick={() => pick(items.length ? [] : eligible.slice(0, batch).map(({ g }) => g.id))}
        >
          {items.length ? 'Deselect all' : 'Select spare'}
        </Button>
      </div>
      <small>Spare gear excludes possible upgrades and Legendary or better items.</small>
      <Choices {...model} />
      <div class="clearTotal stack tight" aria-live="polite">
        <small>
          {high ? 'High rarity · confirm separately' : items.length + ' / ' + batch + ' selected'}
        </small>
        {!!items.length &&
          (selling ? (
            <strong class="honey">{returns(items, selling)}</strong>
          ) : (
            <SalvagePreview p={me()} items={items} />
          ))}
      </div>
      <Button disabled={!items.length || working.value} accent={high ? 'red' : 'gold'} onClick={submit}>
        {selling ? (atStall ? 'Review sale' : 'Take selection to Mira') : 'Review salvage'}
      </Button>
    </>
  );
}
