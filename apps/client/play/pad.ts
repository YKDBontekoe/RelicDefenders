import { bindPad, gamepad, padActive, padDraft, settings, type Binding } from '../settings';
import { closePicker, openPicker } from './picker';

type PadFrame = {
  axes: number[];
  held: boolean[];
  pressed: number[];
  released: number[];
  fresh: boolean;
};

let connected = '';
let held: boolean[] = [];
let stickHeld = false;
let activeSticks = [false, false];
let gatedSticks = [false, false];
const gatedButtons = new Set<number>();
let repeating = '';
let repeatAt = 0;
let focusScope: ParentNode | undefined;

export function stopPad() {
  padActive.value = false;
  padDraft.value = undefined;
  repeating = '';
  focusScope = undefined;
  gatedButtons.clear();
  gatedSticks = [false, false];
}
/** The first connected controller, or undefined without one or without access. */
export function padDevice() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected !== false && !!p);
  } catch {
    // Gamepad access can be disabled by the embedding document.
    return undefined;
  }
}

/** One edge per physical press. Reconnecting with a trigger down does not
 * fire it again, and an idle stick cannot take focus from the keyboard. */
export function readPad(): PadFrame | undefined {
  const pad = padDevice();
  if (!pad) {
    if (connected) {
      connected = gamepad.value = '';
      held = [];
      stopPad();
    }
    return;
  }
  const name = pad.index + ':' + pad.id;
  const deadzone = settings.peek().deadzone;
  const axes = [0, 1, 2, 3].map((i) => {
    const raw = pad.axes[i] ?? 0;
    return Math.abs(raw) > deadzone
      ? (Math.sign(raw) * (Math.min(1, Math.abs(raw)) - deadzone)) / (1 - deadzone)
      : 0;
  });
  const tilted = axes.some((v) => Math.abs(v) > 0.06);
  const buttons = pad.buttons.slice(0, 16).map((button) => button.pressed || button.value > 0.55);
  const pressed: number[] = [],
    released: number[] = [];
  buttons.forEach((value, i) => {
    if (value !== !!held[i]) (value ? pressed : released).push(i);
  });
  held = buttons;
  const moved = tilted && !stickHeld;
  stickHeld = tilted;
  if (name !== connected || document.hidden || !document.hasFocus()) {
    connected = name;
    gamepad.value = pad.id || 'Standard controller';
    stopPad();
    return;
  }
  const fresh = !padActive.peek();
  if (fresh && !moved && !pressed.length) return;
  padActive.value = true;
  return { axes, held, pressed, released, fresh };
}

/** Entering a different control scheme must not turn a held movement into
 * changing a setting, or a held cancel button into a dodge on return. */
export function gateHeld(frame: PadFrame, changed: boolean) {
  const moving = [0, 2].map((i) => Math.hypot(frame.axes[i], frame.axes[i + 1]) > 0.1);
  if (changed) {
    gatedButtons.clear();
    frame.held.forEach((on, i) => {
      if (on && !frame.pressed.includes(i)) gatedButtons.add(i);
    });
    gatedSticks = moving.map((on, i) => on && activeSticks[i] && !frame.fresh);
  }
  activeSticks = moving;
  for (const i of frame.released) gatedButtons.delete(i);
  if (gatedButtons.size) frame.held = frame.held.map((on, i) => on && !gatedButtons.has(i));
  for (const [i, locked] of gatedSticks.entries()) {
    if (!moving[i]) gatedSticks[i] = false;
    else if (locked) frame.axes[2 * i] = frame.axes[2 * i + 1] = 0;
  }
}

const controls =
  'button:not([data-roving][tabindex="-1"]),input:not([type="hidden"]):not([type="color"]),select,textarea,a[href],[tabindex="0"]';
function enabled(el: HTMLElement) {
  if (
    !el.matches(controls) ||
    el.matches(':disabled,[aria-disabled="true"]') ||
    el.closest('[hidden],[inert],[aria-hidden="true"]')
  )
    return false;
  if (!el.offsetWidth || !el.offsetHeight) return false;
  const style = getComputedStyle(el);
  return style.visibility === 'visible' && style.pointerEvents !== 'none';
}
function show(el?: HTMLElement) {
  if (!el) return;
  padDraft.value = undefined;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}
function scope() {
  return (
    document.querySelector<HTMLElement>('.picker') ??
    Array.from(document.querySelectorAll<HTMLElement>('.modal')).at(-1) ??
    document.querySelector<HTMLElement>('.vote') ??
    document.querySelector<HTMLElement>('[role="dialog"],.training,.chatbox') ??
    document
  );
}
function preferred(items: HTMLElement[], root: ParentNode) {
  if (root instanceof HTMLElement && root.matches('.modal')) {
    const safest = items.find((el) => el.hasAttribute('data-pad-dismiss'));
    if (safest) return safest;
  }
  return (
    items.find((el) =>
      el.matches(
        '.settingsNav nav [aria-pressed="true"],.serviceChoice,.loginActions .enter,.mapLeft button,.journey.primary',
      ),
    ) ?? items[0]
  );
}
function adjustField(el: HTMLElement, step: number) {
  if (el instanceof HTMLSelectElement) {
    const options = Array.from(el.options).filter((o) => !o.disabled && !o.hidden);
    if (!options.length) return true;
    const index = options.findIndex((o) => o.selected);
    const next = options[(index + step + options.length) % options.length];
    if (el.dataset.mapbutton !== undefined) {
      padDraft.value = { index: Number(el.dataset.mapbutton), binding: next.value as Binding };
      return true;
    }
    el.value = next.value;
  } else if (
    el instanceof HTMLInputElement &&
    ['range', 'number'].includes(el.type) &&
    !el.readOnly &&
    el.step !== 'any'
  ) {
    if (step > 0) el.stepUp();
    else el.stepDown();
  } else return false;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

// D-pad and stick navigate spatially. Bumpers traverse DOM order so grids,
// narrow lists and columns beside editable fields remain fully reachable.
function focusPad(root: ParentNode, current: HTMLElement, dx: number, dy: number, linear: number) {
  // A composite control has a single tab stop. Let its arrow-key handler
  // navigate inside it and keep bumpers available for leaving the group.
  if (!linear && current.hasAttribute('data-roving')) {
    const key = dx ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp';
    current.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    return;
  }
  if (dx && adjustField(current, dx)) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(controls)).filter(enabled);
  if (!items.length) return;
  if (linear) {
    show(items[(items.indexOf(current) + linear + items.length) % items.length]);
    return;
  }
  const r = current.getBoundingClientRect();
  let best: HTMLElement | undefined,
    score = Infinity;
  for (const option of items) {
    if (option === current) continue;
    const q = option.getBoundingClientRect();
    const x = q.x + q.width / 2 - r.x - r.width / 2;
    const y = q.y + q.height / 2 - r.y - r.height / 2;
    const forward = x * dx + y * dy;
    if (forward < 3) continue;
    const side = Math.abs(x * dy - y * dx);
    const cost = Math.hypot(x, y) + 2.4 * side;
    if (cost < score) {
      score = cost;
      best = option;
    }
  }
  show(best);
}

function confirm(current: HTMLElement) {
  const draft = padDraft.peek();
  if (current instanceof HTMLSelectElement) {
    if (draft && current.dataset.mapbutton === String(draft.index)) bindPad(draft.index, draft.binding);
    else if (current.dataset.mapbutton !== undefined)
      padDraft.value = { index: Number(current.dataset.mapbutton), binding: current.value as Binding };
    else if (!openPicker(current)) adjustField(current, 1);
  } else if (!current.matches('input[type="range"],input[type="number"]')) current.click();
}

export function resetNavigation() {
  focusScope = undefined;
  repeating = '';
  padDraft.value = undefined;
}
export function navigatePad(frame: PadFrame, back: () => void, dt: number, map = false) {
  const root = scope();
  const { held, pressed, axes } = frame;
  const active = document.activeElement;
  let current =
    active instanceof HTMLElement && root.contains(active) && enabled(active) ? active : undefined;
  const changed = focusScope !== root;
  if (changed) {
    resetNavigation();
    focusScope = root;
  }
  if (pressed.includes(1)) {
    if (closePicker()) return;
    if (padDraft.peek()) {
      padDraft.value = undefined;
      return;
    }
    if (root instanceof HTMLElement && root.matches('.modal,.vote')) {
      const close = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-pad-dismiss]')).find(
        enabled,
      );
      if (close) {
        close.click();
        return;
      }
    }
    back();
    return;
  }
  if (!current) {
    const items = Array.from(root.querySelectorAll<HTMLElement>(controls)).filter(enabled);
    current = preferred(items, root);
    show(current);
    if (!current || pressed.includes(0)) return;
  }
  if (pressed.includes(0)) {
    confirm(current);
    return;
  }
  if (!map && Math.abs(axes[3]) > 0.1) {
    const scroll = current.closest<HTMLElement>('.scroll') ?? root.querySelector<HTMLElement>('.scroll');
    if (scroll) scroll.scrollTop += axes[3] * dt * 0.68;
  }
  const linear = Number(held[5]) - Number(held[4]);
  let dx = Number(held[15]) - Number(held[14]);
  let dy = Number(held[13]) - Number(held[12]);
  if (linear) dx = dy = 0;
  else if (dx) dy = 0;
  else if (!dy && Math.max(Math.abs(axes[0]), Math.abs(axes[1])) > 0.5) {
    if (Math.abs(axes[0]) > Math.abs(axes[1])) dx = Math.sign(axes[0]);
    else dy = Math.sign(axes[1]);
  }
  if (!dx && !dy && !linear) {
    repeating = '';
    return;
  }
  const direction = dx + ',' + dy + ',' + linear;
  const now = performance.now();
  const first = direction !== repeating;
  if (!first && now < repeatAt) return;
  repeating = direction;
  repeatAt = now + (first ? 365 : 125);
  focusPad(root, current, dx, dy, linear);
}
