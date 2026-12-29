import { DefenseId } from '../../../packages/content/ids';
import { defenses, mortarDeadZone } from '../../../packages/content';
import type { Tower } from '../../../packages/sim/types';
import type { LabelSpace } from './labelSpace';
import type { Ghost } from '../render/core/api';
import type { Point } from '../../../packages/content/layout';

const tau = 2 * Math.PI;
const charcoal = '#071620',
  aqua = '#8cffe8',
  blue = '#89cdff',
  gold = '#ffd78c',
  bad = '#ff8466';
type Pair = { x: number; y: number };
type Target = Tower | Ghost;
type Paint = CanvasRenderingContext2D;

/** Scout uses numbered garnet seals. Give a high gate a pointed top,
 * matching the raised-gate symbol on the compass. */
export function gateBadge(c: Paint, x: number, y: number, radius: number, number: number, high: boolean) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  if (high) {
    c.moveTo(-radius, radius * 0.1);
    c.lineTo(-radius, -radius * 0.53);
    c.lineTo(0, -radius * 1.13);
    c.lineTo(radius, -radius * 0.53);
    c.lineTo(radius, radius * 0.1);
    c.arc(0, radius * 0.1, radius, 0, Math.PI);
  } else c.arc(0, 0, radius, 0, tau);
  c.closePath();
  c.fillStyle = '#551f29';
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = high ? gold : '#ffb595';
  c.stroke();
  c.fillStyle = '#fff4dd';
  c.font = '700 ' + Math.round(radius * 1.24) + 'px Manrope';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(number), 0, 0.5);
  c.restore();
}

export function mapSector(t: Pick<Target, 'yaw' | 'arc' | 'kind' | 'range'>, scale: number) {
  // The overhead lens is north-up (+Z). Canvas angles grow clockwise from +X.
  const forward = t.yaw - Math.PI / 2;
  const arc = Math.min(tau, t.arc ?? (defenses[t.kind].arc * Math.PI) / 180);
  return {
    forward,
    start: forward - arc * 0.5,
    end: forward + arc * 0.5,
    directional: arc < tau - 0.001,
    outer: t.range * scale,
    inner: t.kind === DefenseId.Mortar ? mortarDeadZone * scale : 0,
  };
}

function stroke(c: Paint, shade: string, width: number) {
  c.strokeStyle = charcoal;
  c.lineWidth = width + 1.9;
  c.stroke();
  c.strokeStyle = shade;
  c.lineWidth = width;
  c.stroke();
}

/** The terrain shader paints the intersection in 3D. A fine plan outline
 * remains readable over stairs, bridge parapets and overhead mounts. */
export function reachMarker(c: Paint, t: Target, pos: Pair, scale: number, focus: boolean) {
  const { forward, start, end, directional, outer, inner } = mapSector(t, scale);
  if (outer <= inner || outer < 1) return;
  const valid = 'valid' in t ? t.valid : !t.disabled;
  const tone = valid ? (focus ? aqua : blue) : bad;
  c.save();
  c.translate(pos.x, pos.y);
  c.beginPath();
  c.arc(0, 0, outer, start, end);
  if (inner > 0) {
    c.moveTo(inner, 0);
    c.arc(0, 0, inner, 0, tau, true);
  } else if (directional) {
    c.lineTo(0, 0);
    c.closePath();
  }
  if (!focus) {
    c.fillStyle = tone + '09';
    c.fill();
    c.strokeStyle = tone + '8f';
    c.lineWidth = 1;
    c.stroke();
  } else {
    c.globalAlpha = 0.89;
    stroke(c, tone, 1.35);
    if (directional) {
      c.rotate(forward);
      c.beginPath();
      c.setLineDash([4, 5]);
      c.moveTo(Math.min(outer, 16), 0);
      c.lineTo(outer, 0);
      c.strokeStyle = tone;
      c.lineWidth = 1.6;
      c.stroke();
    }
  }
  c.restore();
}

function pointer(c: Paint, yaw: number, offset: number, color: string, size: number) {
  c.save();
  c.rotate(yaw);
  c.translate(0, -offset);
  c.beginPath();
  c.moveTo(-size * 0.83, size * 0.32);
  c.lineTo(0, -size);
  c.lineTo(size * 0.83, size * 0.32);
  c.lineTo(0, -size * 0.02);
  c.closePath();
  c.strokeStyle = charcoal;
  c.lineWidth = 1.8;
  c.fillStyle = color;
  // Paths are composited behind labels. Paint the bright face first
  // in that pass so the outline cannot swallow a compact arrow.
  const behind = c.globalCompositeOperation === 'destination-over';
  if (behind) c.fill();
  c.stroke();
  if (!behind) c.fill();
  c.restore();
}

export function towerBadge(c: Paint, t: Target, pos: Pair, owned: boolean, focus: boolean, compact: boolean) {
  const ghost = 'valid' in t;
  const valid = ghost ? t.valid : !t.disabled;
  const color = valid ? (focus && !ghost ? gold : owned ? aqua : blue) : bad;
  const radius = (focus ? 10 : 7.8) * (compact ? 0.91 : 1);
  c.save();
  c.translate(pos.x, pos.y);
  c.lineJoin = 'round';
  c.beginPath();
  if (t.surface === 'ceiling') {
    c.moveTo(0, radius + 2);
    c.lineTo(-radius, radius * 0.25);
    c.lineTo(-radius, -radius);
    c.lineTo(radius, -radius);
    c.lineTo(radius, radius * 0.25);
    c.closePath();
  } else if (t.surface === 'wall') c.roundRect(-radius, -radius, 2 * radius, 2 * radius, 2.4);
  else c.arc(0, 0, radius, 0, tau);
  c.fillStyle = charcoal;
  c.fill();
  stroke(c, color, focus ? 1.9 : 1.35);
  c.fillStyle = valid ? '#fff5d8' : bad;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 ' + (focus ? 12 : 10) + 'px Manrope, sans-serif';
  c.fillText(valid ? String(t.tier ?? 1) : '×', 0, 0);
  if (focus || (t.arc ?? (defenses[t.kind].arc * Math.PI) / 180) < tau - 0.001)
    pointer(c, t.yaw, radius + (focus ? 6 : 3), color, focus ? 6 : 3.4);
  c.restore();
}

export function mapReticle(c: Paint, p: Pair, active: boolean) {
  c.save();
  c.translate(p.x, p.y);
  c.beginPath();
  const r = active ? 14 : 7;
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.moveTo(r - 4, r);
    c.lineTo(r, r);
    c.lineTo(r, r - 4);
  }
  c.lineJoin = 'round';
  stroke(c, '#fff3d4', 1.45);
  c.restore();
}

/** Keep the spacing on the original path when a label covers a turn.
 * Never move a chevron off its route or stack arrows on a shared approach. */
export function routeArrows(
  lane: Point[],
  project: (p: Point) => Pair,
  small: boolean,
  space: LabelSpace,
  draw: (x: number, y: number, yaw: number, descending: boolean) => void,
) {
  if (lane.length < 2) return;
  let a = project(lane[0]);
  let next = small ? 25 : 38;
  const interval = small ? 58 : 86;
  const width = small ? 10 : 12;
  for (let j = 1; j < lane.length; j++) {
    const b = project(lane[j]);
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    while (next < len) {
      const x = a.x + (dx * next) / len,
        y = a.y + (dy * next) / len;
      if (space.place(x, y, width, width) != null)
        draw(x, y, Math.atan2(dx, -dy), lane[j - 1].y > lane[j].y + 0.02);
      next += interval;
    }
    next -= len;
    a = b;
  }
}

export function pathMarkers(
  c: Paint,
  lanes: Point[][],
  project: (p: Point) => Pair,
  small: boolean,
  space: LabelSpace,
) {
  // All tower, player and map labels have claimed their screen area. Keep
  // the dotted routes underneath them, even on a crowded tactical map.
  c.save();
  c.globalCompositeOperation = 'destination-over';
  const arrow = (x: number, y: number, yaw: number, descending: boolean) => {
    c.save();
    c.translate(x, y);
    pointer(c, yaw, 0, descending ? '#ffe098' : '#ffb383', small ? 4.5 : 5);
    c.restore();
  };
  for (const lane of lanes) routeArrows(lane, project, small, space, arrow);
  c.setLineDash([5, 4]);
  c.strokeStyle = '#ffcb96e0';
  c.lineWidth = small ? 1.3 : 1.9;
  c.beginPath();
  for (const lane of lanes) {
    for (let j = 0; j < lane.length; j++) {
      const p = project(lane[j]);
      if (j === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
  }
  c.stroke();
  c.restore();
}
