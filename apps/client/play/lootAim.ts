import type { Drop } from '../../../packages/sim/types';
import { graphics, mapView, me, pocket, snap } from '../store';
import { send } from '../net';
import { allow, building, camera, decor } from './inputState';
import {
  aimedLoot,
  chosenLoot,
  cycleLoot,
  pickLoot,
  reachableItems,
  selectedLoot,
  trackedLoot,
  type Spot,
} from './lootMap';

/** Radians of turning that hand a scrolled choice back to the crosshair. */
const release = 0.12;
const thumb = 36;
const centre = (d: Drop) => graphics.peek()!.project(d.x, d.y + 0.5, d.z);
function inReach() {
  const info = pocket.peek(),
    s = snap.peek();
  return info && s && info.pickupIds?.length ? reachableItems(me(), info, s.config.difficulty) : [];
}
function spots(): Spot[] {
  return inReach().map(({ drop }) => ({ id: drop.loot.id, at: centre(drop) }));
}

let held: { id: string; yaw: number; pitch: number } | undefined;
/** Follow the crosshair after each submitted frame. A choice made by hand lasts until the player turns. */
export function aimLoot() {
  const aimed = mapView.peek()
    ? undefined
    : pickLoot(spots(), innerWidth / 2, innerHeight / 2, {
        current: aimedLoot.peek(),
        tracked: trackedLoot.peek(),
      });
  const { yaw, pitch } = camera;
  const choice = chosenLoot.peek();
  if (!choice) held = undefined;
  else if (held?.id !== choice) held = { id: choice, yaw, pitch };
  else if (Math.hypot(yaw - held.yaw, pitch - held.pitch) > release && aimed) chosenLoot.value = undefined;
  aimedLoot.value = aimed;
}
export function stepLoot(direction = 1) {
  const ids = inReach().map(({ drop }) => drop.loot.id);
  cycleLoot(pocket.peek(), direction, ids);
}
/** Collect the piece under a tap on the scene. The server still checks reach and ownership. */
export function collectAt(x: number, y: number) {
  if (!allow() || mapView.peek() || building.peek() || decor.peek() || !graphics.peek()) return;
  if (pocket.peek()?.promptKind !== 'loot') return;
  const id = pickLoot(spots(), x, y, { current: selectedLoot(pocket.peek()), within: thumb });
  if (id) send({ type: 'claim', id });
}
