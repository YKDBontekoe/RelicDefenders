import { defenses, mortarDeadZone } from '../../../packages/content';
import type { Tower } from '../../../packages/sim/types';
import type { Ghost } from '../render/api';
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
    inner: t.kind === 10 ? mortarDeadZone * scale : 0,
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
  c.stroke();
  c.fillStyle = color;
  c.fill();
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

export function pathMarkers(c: Paint, lane: Point[], project: (p: Point) => Pair, small: boolean) {
  if (lane.length < 2) return;
  c.save();
  c.setLineDash([5, 4]);
  c.strokeStyle = '#ffcb96e0';
  c.lineWidth = small ? 1.3 : 1.9;
  let a = project(lane[0]);
  c.beginPath();
  c.moveTo(a.x, a.y);
  for (let j = 1; j < lane.length; j++) {
    const b = project(lane[j]);
    c.lineTo(b.x, b.y);
  }
  c.stroke();
  c.setLineDash([]);
  let next = small ? 25 : 38;
  const interval = small ? 58 : 86;
  for (let j = 1; j < lane.length; j++) {
    const b = project(lane[j]);
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy);
    while (next < len) {
      c.save();
      c.translate(a.x + (dx * next) / len, a.y + (dy * next) / len);
      pointer(
        c,
        Math.atan2(dx, -dy),
        0,
        lane[j - 1].y > lane[j].y + 0.02 ? '#ffe098' : '#ffb383',
        small ? 4.1 : 5,
      );
      c.restore();
      next += interval;
    }
    next -= len;
    a = b;
  }
  c.restore();
}
