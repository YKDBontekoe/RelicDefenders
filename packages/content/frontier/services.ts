import { biomeAt, biomes, type Cell } from './land';
import type { Component } from './estate';
import { castleRules } from './rules';
import { absolute, envelope } from './placement';
import type { Point } from '../layout';

/** A portable supply order at a frontier stall. Resident-only stock remains in Headquarters. */
export const supplies = { buy: 36, sell: 3, caravanPrice: 30, bulk: 5, visits: 128 } as const;

/** The local ore follows the terrain under the stall after relocation. */
export function localMaterial(seed: number, at: Cell) {
  return biomes[biomeAt(seed, at.x, at.z)].region;
}

/** Measure the nearest point of the same volume used for placement, including mounted defenses. */
function gap(core: Point, part: Component, actor: Point) {
  const q = envelope(core, part);
  return Math.hypot(
    Math.max(0, Math.abs(actor.x - q.x) - q.w / 2),
    Math.max(0, Math.abs(actor.z - q.z) - q.d / 2),
    Math.max(0, q.y - actor.y, actor.y - q.y - q.h),
  );
}

/** Large facilities are usable from every outside wall. */
export function atService(core: Point, part: Component, actor: Point) {
  return !part.unfinished && part.hp > 0 && gap(core, part, actor) <= castleRules.service * 0.58;
}

/** The owner can repair from a wall face or roof, including at the far end of a gatehouse. */
export function repairReach(core: Point, actor: Point, part?: Component) {
  const distance = part
    ? gap(core, part, actor)
    : Math.hypot(core.x - actor.x, core.y - actor.y, core.z - actor.z);
  return distance <= castleRules.repairReach;
}

/** Foot position for the shared practice target on the training deck. */
export function yardMark(core: Point, part: Component) {
  const p = absolute(core, part);
  return { ...p, y: p.y + 0.12 };
}
