import type { Cell } from '../../../packages/content/frontier/land';
import { field } from '../../../packages/content/frontier/land';
import { LabelSpace } from './labelSpace';

const size = 336;
const centre = size / 2;
const width = (v: number) => (v * 100) / size;
const scaled = (v: number) => width(v) + 'cqw';
function point(p: Cell, q: Cell) {
  return { x: centre + ((q.x - p.x) * centre) / field.view, y: centre - ((q.z - p.z) * centre) / field.view };
}

/** The map uses chart-relative units, so labels can be placed without reading the DOM. */
export function chartPoint(p: Cell, q: Cell) {
  const { x, y } = point(p, q);
  return { left: width(x) + '%', top: width(y) + '%' };
}

/** Reserve the player, threats and landmarks first. Try the two closest rows before
 * moving a short name to one side. A crowded pin still has its icon and list entry. */
export function chartLabels<T extends Cell & { name: string }>(player: Cell, pins: T[], threats: Cell[]) {
  const space = new LabelSpace();
  space.reset(size, size);
  space.reserve(centre, centre, 26, 26);
  for (const q of pins) {
    const { x, y } = point(player, q);
    space.reserve(x, y, 18, 18);
  }
  for (const q of threats) {
    const { x, y } = point(player, q);
    space.reserve(x, y, 9, 9);
  }
  const labels = new Map<T, { marginLeft: string; marginTop: string; maxWidth: string }>();
  for (const q of pins) {
    const { x, y } = point(player, q);
    const w = Math.min(128, Math.max(42, q.name.length * 6.9 + 6));
    const side = (x < centre ? -1 : 1) * (w / 2 + 13);
    for (const [dx, dy] of [
      [0, 21],
      [0, -21],
      [side, 0],
      [-side, 0],
    ]) {
      if (space.place(x + dx, y + dy, w, 16) == null) continue;
      labels.set(q, { marginLeft: scaled(dx), marginTop: scaled(dy), maxWidth: scaled(w) });
      break;
    }
  }
  return labels;
}
