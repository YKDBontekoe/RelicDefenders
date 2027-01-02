import { signal } from '@preact/signals';
import { TouchContacts, holdAction, swipeScale, type HoldAction, type TouchRole } from './touch';
import { setupViewport, touchUI } from './touchViewport';

type Handlers = {
  activate: () => void;
  surface: () => TouchRole | undefined;
  press: (key: HoldAction) => void;
  look: (dx: number, dy: number) => void;
  orbit: (dx: number, dy: number) => void;
  point: (x: number, y: number) => void;
  draw: (step: 'start' | 'move' | 'end' | 'cancel') => void;
  ping: () => void;
  /** A short, still touch on the scene, in CSS pixels. */
  tap: (x: number, y: number) => void;
  resize: () => void;
};

export const touch = new TouchContacts();
export const touchAim = signal(false);
const elements = new Map<number, HTMLElement>();
// Browsers synthesize clicks only for a primary touch. Track secondary
// gameplay taps so the other thumb can act without releasing the stick.
const taps = new Map<number, HTMLButtonElement>();
const tapMs = 280,
  tapSlop = 10;
let glance: { id: number; x: number; y: number; time: number } | undefined;
let radius = 36;
let drawing = false;
/** End the look gesture. True if it was short and still enough to be a tap. */
function endGlance(e: PointerEvent) {
  if (glance?.id !== e.pointerId) return false;
  const quick = e.timeStamp - glance.time < tapMs;
  glance = undefined;
  return quick;
}
function restore(el: HTMLElement) {
  el.removeAttribute('data-held');
  el.removeAttribute('data-sprint');
  el.style.removeProperty('--stick-x');
  el.style.removeProperty('--stick-y');
}

export function resetTouch() {
  if (!elements.size && !taps.size && !touchAim.peek() && !touch.pending) return;
  for (const element of elements.values()) restore(element);
  elements.clear();
  taps.clear();
  touch.clear();
  touchAim.value = false;
  drawing = false;
  glance = undefined;
}

export function setupTouch(canvas: HTMLCanvasElement, handlers: Handlers) {
  const cancel = () => {
    if (drawing) handlers.draw('cancel');
    resetTouch();
  };
  const resized = () => {
    if (!touchUI.peek()) return;
    cancel();
    handlers.resize();
  };
  setupViewport(cancel);
  window.addEventListener('resize', resized);
  window.screen.orientation?.addEventListener('change', resized);
  window.addEventListener('pagehide', cancel);

  const update = (e: PointerEvent) => {
    const element = elements.get(e.pointerId);
    if (!element) return;
    if (glance?.id === e.pointerId && Math.hypot(e.clientX - glance.x, e.clientY - glance.y) > tapSlop)
      glance = undefined;
    const change = touch.move(e.pointerId, e.clientX, e.clientY, radius);
    if (!change) return;
    const { role, dx, dy } = change;
    if (role === 'move') {
      element.style.setProperty('--stick-x', touch.stick.left + 'px');
      element.style.setProperty('--stick-y', touch.stick.top + 'px');
      element.toggleAttribute('data-sprint', touch.stick.sprint);
    } else if (role === 'orbit') {
      handlers.orbit(dx, dy);
    } else if (role === 'map' || role === 'draw') {
      handlers.point(e.clientX, e.clientY);
      if (role === 'draw') handlers.draw('move');
    } else if ((role === 'look' || role === 'fire' || role === 'alt') && (dx || dy)) {
      const multiplier = swipeScale(innerWidth, innerHeight);
      handlers.look(dx * multiplier, dy * multiplier);
    }
  };

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      handlers.activate();
      const element =
        e.target === canvas
          ? canvas
          : e.target instanceof Element
            ? e.target.closest<HTMLElement>('[data-touch-hold]')
            : null;
      if (!element) {
        if (!e.isPrimary && e.target instanceof Element) {
          const button = e.target.closest<HTMLButtonElement>(
            '.hud button[data-touch], .hud .tray button, .hud .gun, .hud .supply, .hud .ready, .hud .roomLink',
          );
          if (button && !button.disabled) {
            e.preventDefault();
            button.setPointerCapture(e.pointerId);
            taps.set(e.pointerId, button);
          }
        }
        return;
      }
      // Suppress compatibility mouse presses on the 3D canvas and hold
      // controls only. Ordinary menu and ability buttons still receive clicks.
      e.preventDefault();
      const surface = handlers.surface();
      if (!surface) return;
      const button = element.dataset.touch;
      const command = holdAction(button);
      const role = element === canvas ? surface : button === 'move' ? 'move' : command;
      if (!role || (element !== canvas && surface !== 'look')) return;
      let x = e.clientX,
        y = e.clientY;
      if (role === 'move') {
        const box = element.getBoundingClientRect();
        x = box.x + box.width / 2;
        y = box.y + box.height / 2;
        radius = Math.max(26, Math.min(42, box.width * 0.32));
      }
      if (!touch.begin(e.pointerId, role, x, y)) return;
      elements.set(e.pointerId, element);
      if (role === 'look') glance = { id: e.pointerId, x, y, time: e.timeStamp };
      element.setPointerCapture(e.pointerId);
      if (element !== canvas) element.setAttribute('data-held', '');
      if (role === 'map' || role === 'draw') {
        handlers.point(x, y);
        if (role === 'draw') {
          drawing = true;
          handlers.draw('start');
        }
      } else if (role === 'move') update(e);
      else if (command) handlers.press(command);
    },
    { capture: true, passive: false },
  );

  const finish = (e: PointerEvent) => {
    const button = taps.get(e.pointerId);
    if (button) {
      taps.delete(e.pointerId);
      if (e.type === 'pointerup' && button.contains(document.elementFromPoint(e.clientX, e.clientY))) {
        button.click();
      }
      return;
    }
    const element = elements.get(e.pointerId);
    if (!element) return;
    const cancelled = e.type !== 'pointerup';
    const role = touch.end(e.pointerId, cancelled);
    elements.delete(e.pointerId);
    restore(element);
    if (role === 'map' && !cancelled) handlers.ping();
    if (endGlance(e) && !cancelled) handlers.tap(e.clientX, e.clientY);
    if (role === 'draw') {
      drawing = false;
      handlers.draw(cancelled ? 'cancel' : 'end');
    }
  };
  window.addEventListener('pointermove', update, true);
  window.addEventListener('pointerup', finish, true);
  window.addEventListener('pointercancel', finish, true);
  window.addEventListener('lostpointercapture', finish, true);
}
