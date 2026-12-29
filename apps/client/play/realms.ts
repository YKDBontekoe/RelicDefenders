import { neighbor, realms, type RealmTarget, type RealmView } from '../render/core/realms';

const key = 'relic.realms.v1';
const all = (1 << realms.length) - 1;
type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>;
type Drag = {
  id: number;
  x: number;
  y: number;
  width: number;
  axis?: 'horizontal' | 'vertical';
};
type Settle = { start: number; from: number; to: number; duration: number };
export type RealmEvent = { kind: 'travel' | 'secret'; index: number; notice?: string };

function restore(storage: StorageAccess) {
  try {
    const saved: unknown = JSON.parse(storage().getItem(key) ?? 'null');
    if (saved && typeof saved === 'object' && 'index' in saved && 'mask' in saved) {
      const { index, mask } = saved;
      if (
        typeof index === 'number' &&
        typeof mask === 'number' &&
        Number.isInteger(index) &&
        Number.isInteger(mask) &&
        index >= 0 &&
        index < realms.length &&
        mask >= 1 &&
        mask <= all
      ) {
        return { index, mask: mask | (1 << index) | 1 };
      }
    }
  } catch {
    /* Storage can be blocked even in a supported browser. */
  }
  return { index: 0, mask: 1 };
}

/** One carousel for the title and camp. Move the visible world while dragging,
 * then commit the preference on release, even if a menu opens during the ease. */
export class RealmWheel {
  private saved;
  private showing: number;
  private slide = 0;
  private drag?: Drag;
  private settle?: Settle;
  private activated?: { at: number; target: number };
  private wheelDistance = 0;
  private wheelAt = -Infinity;
  private wheelLatched = false;
  private mouseX = 0;
  private mouseY = 0;
  private readonly seed = Math.random() * 1000;

  constructor(private readonly storage: StorageAccess = () => localStorage) {
    this.saved = restore(storage);
    this.showing = this.saved.index;
  }

  get selected() {
    return this.saved.index;
  }

  private advance(now: number, still = false) {
    const shift = this.settle;
    if (!shift) return;
    const t = Math.max(0, (now - shift.start) / shift.duration);
    if (still || t >= 1) {
      this.slide = 0;
      this.showing = this.selected;
      this.settle = undefined;
      return;
    }
    this.slide = shift.from + (shift.to - shift.from) * t * t * (3 - 2 * t);
  }

  frame(now: number, still: boolean): RealmView {
    this.advance(now, still);
    const reaction = this.activated;
    const age = reaction ? Math.max(0, (now - reaction.at) / 1000) : Infinity;
    if (age >= 4) this.activated = undefined;
    return {
      index: this.showing,
      slide: still ? 0 : this.slide,
      x: still ? 0 : this.mouseX,
      y: still ? 0 : this.mouseY,
      seed: this.seed,
      reaction: reaction && age < 4 ? { age, target: reaction.target } : undefined,
    };
  }

  hover(x: number, y: number) {
    this.mouseX = Math.max(-1, Math.min(x, 1));
    this.mouseY = Math.max(-1, Math.min(y, 1));
  }

  start(id: number, x: number, y: number, width: number, now: number) {
    this.advance(now);
    if (this.drag || this.settle || width <= 0) return false;
    this.drag = { id, x, y, width };
    return true;
  }

  move(id: number, x: number, y: number) {
    const drag = this.drag;
    if (!drag || drag.id !== id) return;
    const dx = drag.x - x,
      dy = drag.y - y;
    if (!drag.axis && Math.hypot(dx, dy) > 7)
      drag.axis = Math.abs(dx) > Math.abs(dy) * 1.24 ? 'horizontal' : 'vertical';
    if (drag.axis === 'horizontal') {
      this.slide = Math.tanh(dx / (drag.width * 0.68));
    }
  }

  private shift(step: number, now: number): RealmEvent {
    const index = neighbor(this.showing, step);
    const mask = this.saved.mask | (1 << index);
    const notice =
      this.saved.mask === 1
        ? 'A new perspective...'
        : mask === all && this.saved.mask !== all
          ? "You've seen every realm."
          : undefined;
    this.saved = { index, mask };
    this.activated = undefined;
    this.settle = { start: now, from: this.slide, to: Math.sign(step), duration: 760 };
    try {
      this.storage().setItem(key, JSON.stringify(this.saved));
    } catch {
      /* Keep selection and discoveries in memory for this session. */
    }
    return { kind: 'travel', index, notice };
  }

  stop(
    id: number,
    x: number,
    y: number,
    now: number,
    targets: readonly RealmTarget[],
  ): RealmEvent | undefined {
    const drag = this.drag;
    if (!drag || drag.id !== id) return;
    this.move(id, x, y);
    this.drag = undefined;
    const threshold = Math.max(42, Math.min(140, drag.width * 0.11));
    if (drag.axis === 'horizontal' && Math.abs(x - drag.x) >= threshold) return this.shift(this.slide, now);
    if (drag.axis) {
      this.returnToRest(now);
      return;
    }
    // On compact screens the minimum touch radii of two mushroom caps
    // can overlap. Keep the centre of every cap independently tappable.
    let target = -1;
    let nearest = Infinity;
    for (const [i, t] of targets.entries()) {
      const gap = Math.hypot(x - t.x, y - t.y);
      if (gap <= t.radius && gap < nearest) {
        target = i;
        nearest = gap;
      }
    }
    if (target < 0 || (this.activated && now - this.activated.at < 750)) return;
    this.activated = { at: now, target };
    return { kind: 'secret', index: this.selected };
  }

  private returnToRest(now: number) {
    if (this.slide) this.settle = { start: now, from: this.slide, to: 0, duration: 360 };
  }

  cancel(now: number, id?: number) {
    if (id !== undefined && this.drag?.id !== id) return;
    this.hover(0, 0);
    if (!this.drag) return;
    this.drag = undefined;
    this.returnToRest(now);
  }

  scroll(dx: number, dy: number, now: number) {
    if (this.drag || Math.abs(dx) < 1 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
    this.advance(now);
    if (now - this.wheelAt > 160) {
      this.wheelDistance = 0;
      this.wheelLatched = false;
    }
    this.wheelAt = now;
    // Ignore inertia once a physical swipe has committed, including a
    // tail that is still arriving when the cinematic ease ends.
    if (this.settle || this.wheelLatched) return;
    this.wheelDistance += dx;
    if (Math.abs(this.wheelDistance) < 60) return;
    this.wheelLatched = true;
    return this.shift(this.wheelDistance, now);
  }
}

export const menuRealms = new RealmWheel();
