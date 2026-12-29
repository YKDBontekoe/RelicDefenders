import { RegionId } from '../content/ids';
import { beneath, type Point, type Solid } from '../content/layout';
import { liftHeight, liftStop } from '../content/lifts';
import type { Arena } from './arena';
import { clamp } from './move';

function aboard(s: Solid, p: Point) {
  return beneath(s, p.x, p.z) && Math.abs(p.y - s.h) < 0.02;
}

/** Riders can work the winch locally, even in a solo preparation round.
 * The central switch remains available for a teammate on the ground. */
export function cageAt(a: Arena, p: Point) {
  if (a.world.map !== RegionId.CrownOfChains) return;
  return a.scene.solids.find((q) => q.kind === 'lift' && aboard(q, p));
}

/** Advance both sides of the counterweight before the next player step.
 * Airborne riders can jump off. Drops and temporary summons travel with
 * their support, and a rising deck catches a falling player from below. */
export function advanceLifts(a: Arena) {
  const w = a.world;
  if (w.liftStep == null) return;
  const target = liftStop(w.state);
  const step = w.liftStep + Math.sign(target - w.liftStep);
  for (const q of a.scene.solids) {
    if (q.kind !== 'lift') continue;
    const h = liftHeight(q.x, step);
    for (const m of a.members.values()) {
      for (const drop of m.data.drops) if (aboard(q, drop)) drop.y = h;
      const p = m.view;
      if (!beneath(q, p.x, p.z)) continue;
      const riding = p.grounded && aboard(q, p);
      if (!riding && p.y >= h) continue;
      // The skyways meet three edges of each cage. Keep a rider inside
      // the rails when passing their undersides, then release at the top.
      const clearance = 0.412;
      if (h + 1.77 > 4.45 && h < 4.55) {
        const dx = q.w / 2 - clearance,
          dz = q.d / 2 - clearance;
        p.x = clamp(p.x, q.x - dx, q.x + dx);
        p.z = clamp(p.z, q.z - dz, q.z + dz);
      }
      p.y = h;
      if (p.vy < 0) p.vy = 0;
    }
    for (const { view: t } of a.structures)
      if (t.temporary && t.surface === 'ground' && aboard(q, t)) t.y = h;
    q.h = h;
  }
  a.physics.moveLifts();
  if (step === target) delete w.liftStep;
  else w.liftStep = step;
}
