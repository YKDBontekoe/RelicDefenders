import type { ComponentChildren } from 'preact';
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
import { go, me, toast, type Screen } from '../store';
import { headquarters } from '../net';
import { Button, ItemArt, Rule } from './common';

// A source link selects the relevant service once. Later visits, even with
// another hero, use the normal default selection.
let focus: Discovery | undefined;
export function visitSource(screen: Screen, entry: Discovery) {
  focus = entry;
  go(screen);
}
export function useSource() {
  const [entry] = useState(() => {
    const target = focus;
    focus = undefined;
    return target;
  });
  return entry;
}
export function Training() {
  return (
    <Button
      onClick={() => {
        toast('Use the Training Grounds and Defense Workshop in headquarters.');
        void headquarters();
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
