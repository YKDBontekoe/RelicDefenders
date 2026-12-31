import type { Point } from '../../../packages/content/layout';
import type { Player, Snapshot } from '../../../packages/sim/types';
import { dist2 } from '../../../packages/sim/move';

type Bearing = { x: number; y: number; angle: number };
export function bearing(
  player: Pick<Player, 'x' | 'z' | 'yaw'>,
  target: Pick<Point, 'x' | 'z'>,
  width: number,
  height: number,
): Bearing {
  const phi = Math.atan2(target.x - player.x, target.z - player.z) - player.yaw;
  const dx = Math.sin(phi),
    dy = -Math.cos(phi);
  // An ellipse keeps side markers at the edge while clearing the ability tray and wave header.
  const length = 1 / Math.hypot(dx / (width * 0.422), dy / (height * 0.26));
  return { x: dx * length, y: dy * length, angle: Math.atan2(dy, dx) };
}

export interface Cue extends Bearing {
  label: string;
  kind: 'help' | 'danger' | 'home' | 'loot';
}
function threatened(foe: Snapshot['enemies'][number], p: Player) {
  return !foe.hidden && foe.tell > 0 && (foe.elite || foe.boss >= 0) && dist2(foe, p) <= 12 ** 2;
}
export function compass(
  s: Snapshot,
  p: Player,
  width: number,
  height: number,
  unit: number,
  visible: (position: Point, height: number) => boolean,
  tracked?: Point,
) {
  const cues: Cue[] = [];
  if (s.phase === 'fortress' || p.state === 'extracted' || p.state === 'dead') return cues;
  function add(target: Point, kind: Cue['kind'], label: string, offset: number) {
    if (cues.length >= 4 || visible(target, offset)) return;
    const pos = bearing(p, target, width, height);
    if (cues.some((c) => Math.abs(c.x - pos.x) < 126 * unit && Math.abs(c.y - pos.y) < 38 * unit)) return;
    cues.push({ ...pos, label, kind });
  }
  for (const [i, o] of s.objectives.entries()) {
    if (o.hit > 0 && o.hp > 0)
      add(o, 'danger', s.objectives.length > 1 ? 'Defend ' + String.fromCharCode(i + 65) : 'Defend', 3.85);
  }
  if (p.state === 'alive') {
    for (const a of s.players) {
      if (a.id !== p.id && a.state === 'down' && a.connected)
        add(a, 'help', 'Revive · ' + Math.ceil(a.timer / 30) + 's', 2.62);
    }
    for (const foe of s.enemies) {
      if (!threatened(foe, p)) continue;
      add(foe, 'danger', foe.boss >= 0 ? 'Boss' : 'Elite', 1.8);
    }
  }
  if (tracked && p.state === 'alive')
    add(tracked, 'loot', 'Loot · ' + Math.ceil(Math.sqrt(dist2(p, tracked))) + ' m', 1.05);
  if (s.phase === 'prep' && !s.frontier) {
    for (const [i, o] of s.objectives.entries()) {
      if (o.hit > 0 || dist2(o, p) < 9 ** 2) continue;
      add(
        o,
        'home',
        (s.objectives.length > 1 ? String.fromCharCode(i + 65) + ' · ' : '') +
          Math.round(Math.sqrt(dist2(o, p))) +
          ' m',
        3.85,
      );
    }
  }
  return cues;
}
