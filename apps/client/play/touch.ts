import type { Binding } from '../settings';

const holdActions = [
  'fire',
  'alt',
  'technique',
  'jump',
  'dodge',
  'slide',
  'reload',
  'use',
  'pushVoice',
  'airDash',
  'wallRun',
  'glide',
  'grapple',
  'slam',
  'teleport',
] as const satisfies readonly Binding[];
export type HoldAction = (typeof holdActions)[number];
export type TouchRole = 'move' | 'look' | 'orbit' | 'draw' | 'map' | HoldAction;
type Contact = { role: TouchRole; x: number; y: number; dragging: boolean };

const heldKeys = new Set<string>(holdActions);
export function holdAction(key: string | undefined): HoldAction | undefined {
  return key && heldKeys.has(key) ? (key as HoldAction) : undefined;
}

/** A small dead zone permits resting a thumb. The outer ring is sprint.
 * The knob can travel only to the rim, even when a finger passes it. */
export function thumbstick(x: number, y: number, radius: number) {
  const d = Math.hypot(x, y);
  const reach = d / Math.max(1, radius);
  const amount = Math.max(0, Math.min(1, (reach - 0.13) / 0.67));
  const ux = x / (d || 1),
    uy = y / (d || 1);
  const rim = Math.min(d, radius);
  return { x: ux * amount || 0, z: -uy * amount || 0, sprint: reach >= 0.95, left: ux * rim, top: uy * rim };
}

/** Keep the same turn under a thumb on phones and tablets, independent
 * of device pixel ratio. The normal camera settings apply afterwards. */
export function swipeScale(width: number, height: number) {
  return Math.PI / Math.max(300, Math.min(640, Math.min(width, height) * 1.15));
}

/** Each pointer owns one role until release. A tap shorter than a simulation
 * tick is delivered once. Cancellation and losing focus clear it immediately. */
export class TouchContacts {
  private contacts = new Map<number, Contact>();
  private owners = new Map<TouchRole, number>();
  private taps = new Set<Binding>();
  stick = thumbstick(0, 0, 1);

  begin(id: number, role: TouchRole, x: number, y: number) {
    if (this.contacts.has(id) || this.owners.has(role)) return false;
    this.contacts.set(id, { role, x, y, dragging: false });
    this.owners.set(role, id);
    const key = holdAction(role);
    if (key) this.taps.add(key);
    return true;
  }
  move(id: number, x: number, y: number, radius: number) {
    const point = this.contacts.get(id);
    if (!point) return;
    const dx = x - point.x,
      dy = y - point.y;
    const role = point.role;
    if (role === 'move') {
      this.stick = thumbstick(dx, dy, radius);
    } else {
      // Ignore tiny involuntary fire-button motion so a tap cannot
      // break target lock. Do not lose distance on a deliberate drag.
      if ((role === 'fire' || role === 'alt') && !point.dragging && Math.hypot(dx, dy) < 4) return;
      point.x = x;
      point.y = y;
      point.dragging = true;
    }
    return { role, dx, dy };
  }
  end(id: number, cancelled: boolean) {
    const point = this.contacts.get(id);
    if (!point) return;
    const role = point.role;
    this.contacts.delete(id);
    this.owners.delete(role);
    if (role === 'move') this.stick = thumbstick(0, 0, 1);
    const key = holdAction(role);
    if (cancelled && key) this.taps.delete(key);
    return role;
  }
  held(key: Binding) {
    if (!this.owners.size) return false;
    const action = holdAction(key);
    return !!action && this.owners.has(action);
  }
  active(key: Binding) {
    return this.held(key) || this.taps.has(key);
  }
  advance() {
    this.taps.clear();
  }
  get pending() {
    return this.taps.size > 0;
  }
  clear() {
    this.stick = thumbstick(0, 0, 1);
    this.contacts.clear();
    this.owners.clear();
    this.taps.clear();
  }
}

export function touchMini(
  width: number,
  height: number,
  left: boolean,
  edges: { left: number; right: number; top: number },
) {
  const radius = Math.max(32, Math.min(64, Math.min(width, height) * 0.091));
  const offset = radius + 16;
  return { radius, cx: left ? edges.left + offset : width - edges.right - offset, cy: edges.top + offset };
}

/** Unobscured play area in CSS pixels. Landscape uses two side trays,
 * portrait puts details above the map and build actions below it. */
export function touchMapFrame(
  width: number,
  height: number,
  edges: { left: number; top: number; right: number; bottom: number },
  placing: boolean,
) {
  const portrait = width <= height;
  const compact = (width <= 720 && !portrait) || height <= 360;
  const button =
    portrait && height <= 660
      ? 39
      : compact
        ? Math.max(39, Math.min(42, width * 0.0637))
        : Math.max(42, Math.min(54, Math.min(width, height) * 0.11));
  const flank =
    !placing || portrait
      ? 0
      : compact
        ? Math.max(146, width * 0.24)
        : Math.max(170, Math.min(260, width * 0.22));
  const x = edges.left + flank;
  const y = edges.top + button * (portrait ? (placing ? 3.62 : 1.6) : 1.24);
  const below = edges.bottom + (portrait && placing ? button * 3.84 : placing ? 0 : 20);
  return {
    x,
    y,
    width: Math.max(1, width - x - edges.right - flank),
    height: Math.max(1, height - y - below),
  };
}
