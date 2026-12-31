import type { Point, Solid } from '../layout';
import { elevation, ford } from './land';
import { parts, type PartKind } from './rules';

/** Sample the short end across its full traffic lane. An elevated or wet
 * span has no approach. Both the paving and the walking step use this test. */
export function bridgeBank(seed: number, x: number, y: number, z: number, width: number, alongX: boolean) {
  const edge = width / 2 - 0.1;
  for (const offset of [-edge, edge, 0]) {
    const u = x + (alongX ? 0 : offset);
    const v = z + (alongX ? offset : 0);
    const gap = y - elevation(seed, u, v);
    if (Math.abs(gap) > 0.285 || ford(seed, u, v)) return;
    if (offset === 0) return Math.max(0, gap);
  }
}

/** The lintel, side piers and central timber leaf share one opening in the model and collision. */
export function opening(width: number, height: number) {
  const pillar = width >= 8 ? 2.45 : 0.54;
  return { pillar, span: width - 2 * pillar, lintel: height > 4 ? 3.5 : 2.55, depth: parts.door.d };
}

/** The rear edge is the hinge in all four orientations. Raised planks stay inside the footprint. */
export function raisedDeck(q: Solid, yaw: number): Solid {
  const { w, h, d } = parts.drawbridge;
  const x = Math.round(Math.sin(yaw)),
    z = Math.round(Math.cos(yaw));
  return {
    x: q.x - (x * (d - h)) / 2,
    z: q.z - (z * (d - h)) / 2,
    y: q.y,
    w: x ? h : w,
    d: x ? w : h,
    h: d,
    kind: 'wall',
  };
}

/** Test a neighbouring volume against the deck's quarter turn around the hinge.
 * Adjacent abutments can touch. High clear spans above the free end can cross. */
export function inDrawbridgeArc(q: Solid, yaw: number, other: Solid) {
  if (
    Math.abs(other.x - q.x) >= (q.w + other.w) / 2 - 0.01 ||
    Math.abs(other.z - q.z) >= (q.d + other.d) / 2 - 0.01 ||
    other.y + other.h <= q.y + 0.01
  )
    return false;
  const { d, h } = parts.drawbridge;
  const x = Math.round(Math.sin(yaw)),
    z = Math.round(Math.cos(yaw));
  const along = x * (other.x - q.x) + z * (other.z - q.z);
  const nearest = along + (d - h) / 2 - (x ? other.w : other.d) / 2;
  const rise = other.y - q.y - h / 2;
  return Math.hypot(Math.max(0, nearest), Math.max(0, rise)) < d - h / 2 - 0.01;
}

/** A hero in the moving deck's path must step clear before using the axle. */
export function onBridge(deck: Solid, yaw: number, player: Point) {
  return inDrawbridgeArc(deck, yaw, {
    x: player.x,
    y: player.y,
    z: player.z,
    w: 0.82,
    d: 0.82,
    h: 1.87,
    kind: 'wall',
  });
}

/** Raising a drawbridge blocks the crossing. An ordinary open gate lets a rider through. */
export function passageAction(kind: PartKind, open?: boolean) {
  if (kind === 'drawbridge') return open ? 'Lower drawbridge' : 'Raise drawbridge';
  return open ? 'Close' : 'Open';
}
