import { useLayoutEffect, useRef } from 'preact/hooks';
import { useSignal } from '@preact/signals';
import { fits, type Gear, type Hero, type Profile } from '../../../../packages/progression';
import { busy, dialog, working } from '../../store';
import { ItemArt } from '../common';

export type GearDrag = ReturnType<typeof useGearDrag>;

export function DragPreview({ drag }: { drag: GearDrag }) {
  const gear = drag.active.value?.gear;
  return (
    <div ref={drag.preview} class={gear ? 'gearDrag' : undefined} aria-hidden="true" hidden={!gear}>
      {gear && <ItemArt gear={gear} />}
    </div>
  );
}

function target(e: PointerEvent) {
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  if (hit?.closest('.gearStorage')) return 'storage';
  const slot = hit?.closest<HTMLElement>('[data-gear-slot]');
  return slot ? Number(slot.dataset.gearSlot) : undefined;
}

export function useGearDrag(
  p: Profile,
  hero: Hero,
  enabled: boolean,
  equip: (gear: Gear, slot: number, remove: boolean) => void,
) {
  const active = useSignal<{ gear: Gear; worn: boolean; over: ReturnType<typeof target> }>();
  const preview = useRef<HTMLDivElement>(null);
  const held = useRef<{ start: PointerEvent; gear: Gear; worn: boolean; timer?: number } | undefined>(
    undefined,
  );
  const dragged = useRef(false);
  const blocked = !enabled || working.value || !!busy.value || !!dialog.value;
  useLayoutEffect(() => {
    if (blocked) return;
    const cancel = () => {
      clearTimeout(held.current?.timer);
      held.current = undefined;
      active.value = undefined;
    };
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('keydown', cancel, true);
    return () => {
      cancel();
      window.removeEventListener('blur', cancel);
      window.removeEventListener('resize', cancel);
      window.removeEventListener('pointerdown', cancel, true);
      window.removeEventListener('keydown', cancel, true);
    };
  }, [active, hero.id, p, blocked]);

  const move = (e: PointerEvent) => {
    if (!held.current) return;
    const { gear, worn } = held.current;
    dragged.current = true;
    const over = target(e);
    if (!active.peek() || active.peek()?.over !== over) active.value = { gear, worn, over };
    preview.current!.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  };
  const finish = (e: PointerEvent) => {
    const press = held.current;
    if (!press || press.start.pointerId !== e.pointerId) return;
    clearTimeout(press.timer);
    held.current = undefined;
    active.value = undefined;
    if (!dragged.current || e.type !== 'pointerup') return;
    const slot = target(e);
    if (slot === 'storage' && press.worn) {
      const from = hero.gear.indexOf(press.gear.id);
      if (from >= 0) equip(press.gear, from, true);
    } else if (typeof slot === 'number' && fits(press.gear, slot) && hero.gear[slot] !== press.gear.id)
      equip(press.gear, slot, false);
  };
  const handlers = {
    onPointerDown(e: PointerEvent) {
      dragged.current = false;
      if (blocked || !e.isPrimary || e.button !== 0) return;
      const tile = (e.target as Element).closest<HTMLElement>('[data-gear]');
      if (!tile) return;
      const gear = p.items.find((item) => item.id === tile.dataset.gear);
      if (!gear || gear.location === 'escrow') return;
      tile.setPointerCapture(e.pointerId);
      held.current = { start: e, gear, worn: tile.hasAttribute('data-gear-slot') };
      if (e.pointerType === 'touch') held.current.timer = window.setTimeout(() => move(e), 250);
    },
    onPointerMove(e: PointerEvent) {
      const press = held.current;
      if (!press || press.start.pointerId !== e.pointerId) return;
      if (!dragged.current) {
        if (Math.hypot(e.clientX - press.start.clientX, e.clientY - press.start.clientY) < 6) return;
        // A swipe before the hold completes belongs to the scrolling grid.
        if (press.timer !== undefined) {
          finish(e);
          return;
        }
      }
      move(e);
    },
    onTouchMove(e: TouchEvent) {
      if (active.peek() && e.cancelable) e.preventDefault();
    },
    onContextMenu(e: MouseEvent) {
      if (active.peek()) e.preventDefault();
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onClickCapture(e: MouseEvent) {
      if (dragged.current && e.detail) e.stopPropagation();
    },
  };
  return { handlers, active, preview };
}
