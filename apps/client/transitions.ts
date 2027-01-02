import { options } from 'preact';
import { openPicker } from './play/picker';

/** How the old screen leaves. `level` only fades, for neighbouring screens and for menus over live play. */
export type Passage = 'deeper' | 'back' | 'level';

/** Longest the old screen may stay up while the browser photographs it. */
const PATIENCE = 250;
let held: (() => void)[] | undefined;
let current: ViewTransition | undefined;
/** A press landed on the fading picture instead of the screen below it. */
let pressed = false;

// Signals and navigation change at once, but the screen itself must wait until its picture is
// taken. Otherwise the picture would show the next screen, or this one with its state cleared.
options.debounceRendering = (render) =>
  queueMicrotask(() => {
    if (held) held.push(render);
    else render();
  });

function release() {
  const waiting = held;
  held = undefined;
  waiting?.forEach((render) => render());
}

// Browsers send every press during a transition to the page root. End the fade at once and
// hand the click to the control the player saw, so quick taps are never lost.
function press() {
  pressed = !!current;
  current?.skipTransition();
}
function passClick(event: MouseEvent) {
  if (!pressed || event.target !== document.documentElement) return;
  pressed = false;
  const below = document.elementFromPoint(event.clientX, event.clientY);
  // A list opens on the press itself, which the fade swallowed.
  if (below instanceof HTMLSelectElement) {
    openPicker(below);
    return;
  }
  const control = below?.closest<HTMLElement>('button,a,label,input');
  control?.focus({ preventScroll: true });
  control?.click();
}

/**
 * Fade a picture of the current screen over whatever renders next. Call before changing any state.
 * The 3D scene and the next screen stay live underneath. Browsers without view transitions change
 * at once.
 */
export function passScreen(passage: Passage) {
  if (!document.startViewTransition || document.hidden) return;
  const root = document.documentElement;
  root.dataset.passage = passage;
  // A second change before the picture is taken shares it.
  if (held) return;
  held = [];
  const fade = document.startViewTransition(() => {
    clearTimeout(timer);
    release();
  });
  const timer = setTimeout(() => {
    fade.skipTransition();
    release();
  }, PATIENCE);
  // Skipping rejects these promises. That is expected and must not reach the error notice.
  fade.updateCallbackDone.catch(() => {});
  fade.ready.catch(() => {});
  current = fade;
  void fade.finished
    .catch(() => {})
    .finally(() => {
      if (current !== fade) return;
      current = undefined;
      delete root.dataset.passage;
    });
}

/** Let presses reach the screen under a fade. */
export function setupTransitions() {
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('click', passClick, true);
}
