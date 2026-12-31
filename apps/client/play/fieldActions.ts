import type { Projection } from './fieldPlacement';
import { mountAvailable } from '../../../packages/content/frontier/circuits';
import { signal, batch } from '@preact/signals';
import type { Risk } from '../../../packages/content/frontier/siege';
import { castleRules } from '../../../packages/content/frontier/rules';
import { localPlayer, me, pocket, snap, toast } from '../store';
import { fieldPending, frontier } from '../net';
import { fieldFocus, type FieldFocus } from './fieldKit';
import { pressed, holds } from './inputState';
import { resetTouch } from './touchControls';

export const chosenMount = signal(0);
export function ride() {
  const p = localPlayer();
  if (!p || fieldPending.peek()) return;
  const off = p.riding != null;
  if (!off && pocket.peek()?.frontier?.combat) return toast('Leave combat before mounting.');
  pressed.delete('fire');
  holds.delete('fire');
  clearActions();
  const estate = pocket.peek()?.frontier?.estate;
  if (estate && !mountAvailable(estate, chosenMount.peek())) chosenMount.value = 0;
  frontier({ type: 'ride', mount: off ? null : chosenMount.peek() });
}
export const scouting = signal(false);
export const rankChoice = signal(0);
export const conditions = signal<Risk[]>([]);
const selection = signal<{ id: string; index: number } | undefined>(undefined);
export const reviewOrder = signal<
  | {
      title: string;
      description: string;
      label: string;
      action: () => void;
      version: string;
      preview?: Projection;
    }
  | undefined
>(undefined);

function revision() {
  const q = pocket.peek()?.frontier;
  const b = snap.peek()?.frontier?.assaults.find((b) => b.id === q?.active);
  return [q?.estate.revision, q?.active, b?.wave, b?.combat].join('/');
}
/** Keep the quote next to the object in view. No action runs until a distinct confirmation. */
export function review(
  title: string,
  description: string,
  label: string,
  action: () => void,
  preview?: Projection,
) {
  resetTouch();
  reviewOrder.value = { title, description, label, action, version: revision(), preview };
}
export function approve() {
  const order = reviewOrder.peek();
  if (!order || fieldPending.peek() || order.preview?.issue) return;
  reviewOrder.value = undefined;
  if (order.version !== revision()) return toast('Your castle changed. Check the new price first.', true);
  order.action();
}
export function clearActions() {
  batch(() => {
    scouting.value = false;
    reviewOrder.value = undefined;
    selection.value = undefined;
  });
}
export function resetPlan() {
  clearActions();
  conditions.value = [];
  rankChoice.value = 0;
}
export function castOff() {
  if (fieldPending.peek() || !scouting.peek()) return;
  frontier(
    { type: 'siege', difficulty: rankChoice.peek(), risks: conditions.peek(), confirm: true },
    resetPlan,
  );
}
export function prepareSiege() {
  const e = pocket.peek()?.frontier?.estate,
    c = e?.castle,
    p = localPlayer();
  if (!c || !p || Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) > castleRules.service || p.riding != null) {
    toast('Approach your core on foot.', true);
    return;
  }
  pressed.delete('fire');
  holds.delete('fire');
  resetTouch();
  scouting.value = true;
}
export function adjustRank(delta: number) {
  rankChoice.value = Math.min(10005, Math.max(0, rankChoice.peek() + delta));
}
export function promptAt() {
  const s = snap.peek(),
    info = pocket.peek()?.frontier;
  const p = localPlayer(s);
  if (!p || !s?.frontier || !info || info.combat) return;
  return fieldFocus(
    s.frontier,
    p,
    info.estate,
    me(),
    info.active,
    info.caches,
    info.circuit,
    chosenMount.peek(),
  );
}
export function optionIndex(focus: FieldFocus) {
  const q = selection.value;
  return q?.id === focus.id && q.index < focus.list.length ? q.index : 0;
}
export function switchOption(change: number) {
  const q = promptAt();
  if (!q || q.list.length < 2) return false;
  selection.value = { id: q.id, index: (optionIndex(q) + q.list.length + change) % q.list.length };
  return true;
}
export function finishWave(cash: boolean) {
  const s = snap.peek();
  const b = s?.frontier?.assaults.find((q) => q.id === pocket.peek()?.frontier?.active);
  if (!b || b.combat || b.owner !== localPlayer(s)?.id || b.saving || fieldPending.peek()) return false;
  if (cash) frontier({ type: 'secure', wave: b.wave, confirm: true });
  else frontier({ type: 'advance', wave: b.wave });
  return true;
}
