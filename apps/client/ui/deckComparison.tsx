import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { classes, defenses, weapons } from '../../../packages/content';
import {
  type Profile,
  type Gear,
  fits,
  slots,
  countStats,
  statNames,
  tiers,
} from '../../../packages/progression';
import { SlotId } from '../../../packages/progression/catalog';
import { compareGear } from '../play/pickups';

export function DeckComparison({ p, gear }: { p: Profile; gear: Gear }) {
  const [selected, select] = useState(-1);
  const choices = slots.flatMap((_, i) => (fits(gear, i) ? [i] : []));
  const slot = choices.includes(selected) ? selected : -1;
  // Floor cards update with the live HUD. Only rebuild a hero when the
  // equipment, profile or comparison target has actually changed.
  const comparisons = useMemo(
    () =>
      p.deck.map((id) => {
        const hero = p.heroes.find((h) => h.id === id);
        if (!hero) return;
        const worn = hero.gear.indexOf(gear.id);
        const view = worn < 0 ? compareGear(p, { id, weapon: 0 }, gear, slot) : undefined;
        return { hero, worn, view };
      }),
    [p, gear, slot],
  );
  return (
    <section class="deckComparison stack tight" aria-label="Deck comparison">
      <b style={{ color: tiers[gear.tier].color }}>
        {gear.name} · Lv. {gear.level}
      </b>
      {choices.length > 1 && (
        <select aria-label="Compare slot" value={slot} onChange={(e) => select(+e.currentTarget.value)}>
          <option value={-1}>Empty or lowest-level slot</option>
          {choices.map((i) => (
            <option value={i}>{slots[i]}</option>
          ))}
        </select>
      )}
      {comparisons.map((row) => {
        if (!row) return null;
        const { hero, worn, view } = row;
        const target = view?.slot ?? worn;
        const label =
          target >= SlotId.RelicI ? defenses[hero.defenses[target - SlotId.RelicI]].name : slots[target];
        return (
          <div key={hero.id} class="deckDelta">
            <b>
              {hero.name} · {classes[hero.classId].name}
            </b>
            {!view ? (
              <small>Equipped · {label}</small>
            ) : (
              <>
                <small>
                  {label} ·{' '}
                  {view.worn
                    ? 'vs. ' + view.worn.name + ' · Lv. ' + view.worn.level
                    : target <= SlotId.OffHand
                      ? 'vs. ' + weapons[classes[hero.classId].weapons[target]].name
                      : 'Empty slot'}
                </small>
                {!view.changes.length && <small>No attribute change</small>}
                {view.changes.map(({ stat, value }) => (
                  <div class="row between" key={stat}>
                    <span>{statNames[stat]}</span>
                    <b class={value > 0 ? 'aqua' : 'warn'}>
                      {value > 0 ? '+' : ''}
                      {value}
                      {countStats.has(stat) ? '' : '%'}
                    </b>
                  </div>
                ))}
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function CompareDrop({ p, gear }: { p: Profile; gear: Gear }) {
  const [open, toggle] = useState(false);
  const control = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = control.current;
    if (!open || !button) return;
    // The pickup scrolls its stats. Reports and merchant cards scroll the
    // enclosing item list instead. Leave the rest of the screen in place.
    const stats = button.parentElement!;
    const pane = stats.closest<HTMLElement>('.scroll') ?? stats;
    const previous = pane.scrollTop;
    // Measure the stats section since the sticky control may already have moved.
    pane.scrollTop =
      pane === stats ? 0 : previous + stats.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    return () => {
      pane.scrollTop = previous;
    };
  }, [open]);
  return (
    <>
      <button
        ref={control}
        type="button"
        class="btn compareDrop"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {open ? 'Hide comparison' : 'Compare deck'}
      </button>
      {open && <DeckComparison p={p} gear={gear} />}
    </>
  );
}
