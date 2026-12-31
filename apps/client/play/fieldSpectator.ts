import { signal } from '@preact/signals';
import { defenses } from '../../../packages/content';
import type { Point } from '../../../packages/content/layout';
import type { Snapshot, Player, Tower } from '../../../packages/sim/types';

const watching = signal('');
type Viewpoint = Point & { key: string; name: string; distance: number };

function batteries(s: Snapshot, center: Point, owner: string) {
  // One per facing keeps cycling useful even in a castle with hundreds of defenses.
  const sides: (Tower | undefined)[] = [];
  for (const t of s.towers) {
    if (t.owner !== owner || t.hp <= 0 || t.component == null) continue;
    const dx = t.x - center.x,
      dz = t.z - center.z;
    const side = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2;
    const old = sides[side];
    if (!old || t.component < old.component!) sides[side] = t;
  }
  return sides;
}

/** Only the local, eliminated defender can follow these points. Hidden players stay hidden. */
export function viewpoints(s: Snapshot, p: Player | undefined, run: string | undefined) {
  const views: Viewpoint[] = [];
  if (!run || p?.state !== 'dead' || !s.frontier) return views;
  const b = s.frontier.assaults.find((q) => q.id === run);
  const c = b && s.frontier.holdings.find((h) => h.owner === b.owner);
  if (!b || !c || !b.participants.some((d) => d.id === p.id)) return views;
  for (const d of b.participants) {
    const q = d.online && s.players.find((m) => m.id === d.id && m.state === 'alive' && m.connected);
    if (q)
      views.push({
        key: run + '/player/' + q.id,
        name: q.name,
        x: q.x,
        y: q.y + 1.57,
        z: q.z,
        distance: 5.86,
      });
  }
  views.push({ key: run + '/core', name: 'Castle core', x: c.x, y: c.y + 2.94, z: c.z, distance: 10.73 });
  for (const [side, t] of batteries(s, c, b.owner).entries()) {
    if (t)
      views.push({
        key: run + '/wall/' + side,
        name: defenses[t.kind].name,
        x: t.x,
        y: t.y + 2.24,
        z: t.z,
        distance: 6.42,
      });
  }
  return views;
}
export function observing(views: Viewpoint[]) {
  return views.find((q) => q.key === watching.value) ?? views[0];
}
export function cycleView(views: Viewpoint[], dir: number) {
  const n = views.length;
  if (!n) return false;
  const index = views.indexOf(observing(views));
  watching.value = views[(index + n + dir) % n].key;
  return true;
}
