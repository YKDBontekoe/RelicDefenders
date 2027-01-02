import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ArrowRight, TrendingDown, TrendingUp } from 'lucide-preact';
import { classes, defenses, elements, powers, weapons } from '../../../../packages/content';
import {
  countStats,
  effects,
  fits,
  resolvedElement,
  setCounts,
  sets,
  slots,
  statNames,
  tiers,
  type Gear,
  type Hero,
  type Profile,
} from '../../../../packages/progression';
import { SlotId } from '../../../../packages/progression/catalog';
import type { Stat } from '../../../../packages/sim/types';
import { compareGear } from '../../play/pickups';
import { Art } from '../art';
import { ItemArt } from '../common';
import { equipmentIcon } from '../equipmentArt';
import { verdict } from './verdict';

type View = NonNullable<ReturnType<typeof compareGear>>;
type Extra = { text: string; gain: boolean };

const place = (h: Hero, slot: number) =>
  slot >= SlotId.RelicI ? defenses[h.defenses[slot - SlotId.RelicI]].name + ' relic' : slots[slot];
const tenth = (n: number) => Math.round(n * 10) / 10;
const amount = (stat: Stat, n: number) => tenth(n) + (countStats.has(stat) ? '' : '%');
/** The difference of the two totals as shown, so 34.9 to 39.1 never reads as 4.1. */
const step = (value: number, before: number, after: number) => tenth(tenth(after) - tenth(before)) || value;

/** What the numbers leave out: boss powers, named effects and pieces of a set. */
function extras(p: Profile, h: Hero, { gear, worn, slot }: View): Extra[] {
  const list: Extra[] = [];
  const add = (text: string, gain: boolean) => list.push({ text, gain });
  if (gear.unique !== worn?.unique) {
    if (gear.unique >= 0) add('Boss power · ' + powers[gear.unique].name, true);
    if (worn && worn.unique >= 0) add('Boss power · ' + powers[worn.unique].name, false);
  }
  const old = worn?.effects ?? [];
  for (const id of gear.effects) if (!old.includes(id)) add(effects[id].name, true);
  for (const id of old) if (!gear.effects.includes(id)) add(effects[id].name, false);
  const before = setCounts(p, h);
  const after = setCounts(p, { ...h, gear: h.gear.map((id, i) => (i === slot ? gear.id : id)) });
  sets.forEach((set, i) => {
    if (before[i] !== after[i])
      add(
        set.name + ' set · ' + before[i] + ' → ' + after[i] + (after[i] === 1 ? ' piece' : ' pieces'),
        after[i] > before[i],
      );
  });
  return list;
}

function Verdict({ view }: { view: View }) {
  const { gear, worn, changes } = view;
  const swapped = gear.unique !== worn?.unique;
  const { better, worse, title } = verdict(
    changes,
    swapped && gear.unique >= 0,
    swapped && (worn?.unique ?? -1) >= 0,
  );
  return (
    <div class="compareVerdict" data-verdict={title}>
      <b>{title}</b>
      {better > 0 && (
        <span class="aqua">
          <TrendingUp /> {better} better
        </span>
      )}
      {worse > 0 && (
        <span class="warn">
          <TrendingDown /> {worse} worse
        </span>
      )}
    </div>
  );
}

function Changes({ p, h, view, limit = Infinity }: { p: Profile; h: Hero; view: View; limit?: number }) {
  const { gear, worn, changes, slot } = view;
  const tool = slot <= SlotId.OffHand || slot >= SlotId.RelicI;
  const element = resolvedElement(p, gear);
  const old = worn ? resolvedElement(p, worn) : 0;
  // An extra shot is one of the largest changes an item can make, but 1 is a small number.
  const weight = (c: View['changes'][number]) => Math.abs(c.value) * (countStats.has(c.stat) ? 100 : 1);
  const rows = [...changes].sort((a, b) => +(b.value > 0) - +(a.value > 0) || weight(b) - weight(a));
  const gains = rows.filter((c) => c.value > 0);
  const losses = rows.filter((c) => c.value < 0);
  const lossRoom = Math.min(losses.length, Math.max(limit - gains.length, Math.ceil(limit / 2)));
  const shown = [...gains.slice(0, limit - lossRoom), ...losses.slice(0, lossRoom)];
  return (
    <>
      {shown.length > 0 && (
        <div class="compareRows">
          {shown.map(({ stat, value, before, after }) => (
            <div key={stat} data-better={value > 0}>
              <span>{statNames[stat]}</span>
              <small>
                {amount(stat, before)} → {amount(stat, after)}
              </small>
              <b>
                {value > 0 ? '+' : ''}
                {amount(stat, step(value, before, after))}
              </b>
            </div>
          ))}
        </div>
      )}
      {shown.length < rows.length && (
        <small>And {rows.length - shown.length} more. Select the item to see every change.</small>
      )}
      <div class="compareExtras">
        {tool && element !== old && (
          <span>
            <b style={{ color: elements[old].color }}>{elements[old].name}</b> →{' '}
            <b style={{ color: elements[element].color }}>{elements[element].name}</b> damage
          </span>
        )}
        {extras(p, h, view).map(({ text, gain }) => (
          <span key={text} class={gain ? 'aqua' : 'warn'}>
            {gain ? '+ ' : '− '}
            {text}
          </span>
        ))}
      </div>
    </>
  );
}

function Side({ label, gear, h, slot }: { label: string; gear?: Gear; h: Hero; slot: number }) {
  // A hero without a weapon in this hand fights with the plain one of the class.
  const basic = slot <= SlotId.OffHand ? classes[h.classId].weapons[slot] : -1;
  return (
    <div class="compareSide" style={{ '--grade': gear ? tiers[gear.tier].color : '#9aa7b8' }}>
      {gear ? <ItemArt gear={gear} /> : <Art sheet="equipment" n={equipmentIcon(slot, basic)} />}
      <small>{label}</small>
      <b>{gear?.name ?? (basic >= 0 ? weapons[basic].name : 'Empty')}</b>
      <small>
        {gear ? tiers[gear.tier].name + ' · Lv. ' + gear.level : basic >= 0 ? 'Basic' : 'No item'}
      </small>
    </div>
  );
}

/** The comparison under the selected item. Touch players have no hover, so this shows the same facts. */
export function GearChanges({ p, h, g, slot }: { p: Profile; h: Hero; g: Gear; slot: number }) {
  if (g.location === 'escrow' || h.gear.includes(g.id)) return null;
  const view = compareGear(p, { id: h.id, weapon: 0 }, g, slot);
  if (!view) return null;
  return (
    <section class="gearChanges" aria-label="Equip changes">
      <Verdict view={view} />
      <small>
        {view.worn ? 'Instead of ' + view.worn.name : 'Nothing worn'} · {place(h, view.slot)}
      </small>
      <Changes p={p} h={h} view={view} />
    </section>
  );
}

function CompareCard({ p, h, g, tile }: { p: Profile; h: Hero; g: Gear; tile: HTMLElement }) {
  const card = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = card.current!;
    if (!el.matches(':popover-open')) el.showPopover();
    const box = tile.getBoundingClientRect();
    const list = tile.parentElement!.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = el;
    // Beside the list, the other tiles stay visible. A narrow window has no room there.
    const beside = list.right + 14 + width <= innerWidth - 8;
    const below = box.bottom + 10 + height <= innerHeight - 8;
    const left = beside ? list.right + 14 : box.left + box.width / 2 - width / 2;
    const top = beside ? box.top - 12 : below ? box.bottom + 10 : box.top - 10 - height;
    el.style.left = Math.max(8, Math.min(left, innerWidth - 8 - width)) + 'px';
    el.style.top = Math.max(8, Math.min(top, innerHeight - 8 - height)) + 'px';
  }, [g, tile, p, h]);
  const view = compareGear(p, { id: h.id, weapon: 0 }, g, -1);
  if (!view) return null;
  const others = slots.flatMap((_, i) => (i !== view.slot && fits(g, i) ? [place(h, i)] : []));
  const wearer = p.heroes.find((other) => other.gear.includes(g.id));
  return (
    // The selected item repeats all of this for a screen reader.
    <div
      ref={card}
      popover="manual"
      class="compareCard"
      aria-hidden="true"
      style={{ '--grade': tiers[g.tier].color }}
    >
      <div class="compareSides">
        <Side label={'Worn · ' + place(h, view.slot)} gear={view.worn} h={h} slot={view.slot} />
        <ArrowRight />
        <Side label={wearer ? 'Worn by ' + wearer.name : 'This item'} gear={g} h={h} slot={view.slot} />
      </div>
      <Verdict view={view} />
      <Changes p={p} h={h} view={view} limit={10} />
      {others.length > 0 && <small>Also fits {others.join(', ')}</small>}
    </div>
  );
}

const delay = 200;

/** Opens the comparison for the tile under the mouse, or the one reached by keyboard or controller. */
export function CompareHover({ p, h, grid }: { p: Profile; h: Hero; grid: RefObject<HTMLElement | null> }) {
  const [tile, show] = useState<HTMLElement>();
  useEffect(() => {
    const el = grid.current;
    if (!el || !('showPopover' in el)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over: HTMLElement | undefined;
    let open = false;
    const set = (next?: HTMLElement) => {
      open = !!next;
      show(next);
    };
    const enter = (target: EventTarget | null) => {
      const next = (target instanceof Element && target.closest<HTMLElement>('[data-compare]')) || undefined;
      if (next === over) return;
      over = next;
      clearTimeout(timer);
      // Crossing the gap between two tiles keeps the card. Moving along the row swaps it at once.
      timer = setTimeout(() => set(next), next ? (open ? 0 : delay) : 90);
    };
    const hide = () => {
      clearTimeout(timer);
      if (open) set();
    };
    const leave = () => {
      over = undefined;
      hide();
    };
    const listen = new AbortController();
    const on = { signal: listen.signal };
    el.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && !e.buttons && enter(e.target), on);
    el.addEventListener('pointerleave', leave, on);
    el.addEventListener(
      'focusin',
      (e) => (e.target as Element).matches(':focus-visible,.padActive :focus') && enter(e.target),
      on,
    );
    el.addEventListener('focusout', leave, on);
    // A press selects or drags the tile, and the inspector takes over.
    window.addEventListener('pointerdown', hide, { ...on, capture: true });
    window.addEventListener('keydown', hide, { ...on, capture: true });
    window.addEventListener('wheel', leave, { ...on, capture: true, passive: true });
    window.addEventListener('blur', leave, on);
    return () => {
      clearTimeout(timer);
      listen.abort();
    };
  }, [grid]);
  const g = tile?.isConnected ? p.items.find((i) => i.id === tile.dataset.compare) : undefined;
  return g && tile ? <CompareCard p={p} h={h} g={g} tile={tile} /> : null;
}
