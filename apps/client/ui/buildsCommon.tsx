import type { ComponentChildren } from 'preact';
import { effect } from '@preact/signals';
import { useState } from 'preact/hooks';
import { ChevronRight, Crosshair, Search, Star } from 'lucide-preact';
import {
  canPay,
  formatCost,
  regions,
  rollQuality,
  tiers,
  type Cost,
  type Discovery,
  type Gear,
} from '../../../packages/progression';
import { go, me, page, type Screen } from '../store';
import { approachResident, visit, visitService } from '../play/visits';
import { Button, ItemArt, Rule } from './common';

// A source link selects the relevant service once. Later visits, even with
// another hero, use the normal default selection.
let focus: { screen: Screen; entry: Discovery; trip?: ReturnType<typeof visit.peek> } | undefined;
effect(() => {
  const active = page.value;
  const trip = visit.value;
  // Going elsewhere cancels an unclaimed shop or recipe link. Never pass a
  // weapon index to the pet or rune catalogue after abandoning a visit.
  if (focus && ((trip && trip !== focus.trip) || (active !== 'play' && active !== focus.screen)))
    focus = undefined;
});
export function visitSource(screen: Screen, entry: Discovery) {
  if (screen === 'market' || screen === 'forge') {
    visitService(screen);
    if (!visit.peek() && page.peek() !== screen) return;
    focus = { screen, entry, trip: visit.peek() };
  } else {
    focus = { screen, entry };
    go(screen);
  }
}
export function useSource() {
  const [entry] = useState(() => {
    const target = focus?.screen === page.peek() ? focus.entry : undefined;
    focus = undefined;
    return target;
  });
  return entry;
}
export function Training() {
  return (
    <Button
      onClick={() => {
        approachResident(4);
      }}
    >
      <Crosshair />
      Train
    </Button>
  );
}
export function SearchFilter({
  value,
  change,
  label,
}: {
  value: string;
  change: (v: string) => void;
  label: string;
}) {
  return (
    <label class="buildSearch">
      <Search />
      <input
        type="search"
        autoComplete="off"
        placeholder={label}
        aria-label={label}
        value={value}
        onInput={(e) => change(e.currentTarget.value)}
      />
    </label>
  );
}
export function NoItems({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="buildEmpty stack">
      <Rule />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function CostLine({ cost }: { cost: Cost }) {
  const p = me();
  return (
    <div class="stack tight">
      <strong class={canPay(p, cost) ? 'honey' : 'warn'}>{formatCost(cost)}</strong>
      {cost.material !== undefined && (
        <small>
          {p.materials[cost.material]} {regions[cost.material]} owned
        </small>
      )}
    </div>
  );
}
export function loadoutWarning(item?: string) {
  if (!item) return '';
  const count = me().heroes.reduce(
    (total, h) => total + h.loadouts.filter((l) => l.gear.includes(item)).length,
    0,
  );
  if (!count) return '';
  return count === 1
    ? 'Losing this item deletes 1 saved loadout.'
    : 'Losing this item deletes ' + count + ' saved loadouts.';
}
export function GearRow({
  g,
  selected,
  onClick,
  note,
}: {
  g: Gear;
  selected?: boolean;
  onClick: () => void;
  note?: string;
}) {
  return (
    <button class="buildItem" type="button" aria-pressed={selected} onClick={onClick}>
      <ItemArt gear={g} />
      <div class="grow">
        <b style={{ color: tiers[g.tier].color }}>{g.name}</b>
        <small>{note ?? tiers[g.tier].name + ' · Lv. ' + g.level + ' · ' + rollQuality(g) + '% roll'}</small>
      </div>
      {g.favorite ? <Star class="honey" /> : <ChevronRight />}
    </button>
  );
}
