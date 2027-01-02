import { recovering } from '../recovery';
import { effect, computed } from '@preact/signals';
import { clamp } from '../../../packages/sim/move';
import {
  back,
  canvas,
  captured,
  chatOpen,
  dialog,
  go,
  mapView,
  orbit,
  page,
  party,
  pocket,
  profile,
  snap,
  status,
  wheelOpen,
} from '../store';
import { settings, bind, padActive, listening, type Binding } from '../settings';
import { stopPad } from './pad';
import { resetTouch, setupTouch } from './touchControls';
import { touchUI } from './touchViewport';
import { visit } from './visits';
import { chosenLoot } from './lootMap';
import { collectAt, stepLoot } from './lootAim';
import { opening, skipOpening } from './opening';
import { heroKeys } from './inputPriority';
import {
  building,
  drawing,
  decor,
  training,
  wheelChoice,
  cursor,
  quick,
  holds,
  device,
  allow,
  reset,
  release,
  capture,
  look,
  startStroke,
  extendStroke,
  finishStroke,
  clearStroke,
} from './inputState';
import { construction, fieldWheel } from './frontier';
import { setBuild, rotate } from './building';
import { cancel, ping, down, press, transitionMenu } from './dispatch';
function keyFor(code: string): Binding | undefined {
  const bindings = settings.peek().bindings;
  const placing = building.peek() || !!decor.peek() || !!construction.peek();
  const matches = (Object.keys(bindings) as Binding[]).filter((k) => bindings[k] === code);
  // Only grid snapping and mastery moves may share a key.
  if (matches.length) return matches.find((k) => k === (placing ? 'snap' : 'technique')) ?? matches[0];
  if (code === 'Mouse3') return 'dodge';
  if (code === 'Mouse4') return 'aim';
  if (code === 'KeyN') return undefined;
  if (/^Numpad[1-4]$/.test(code)) return heroKeys[+code.slice(-1) - 1];
  return undefined;
}
/** Placement can start while a shared key is down, so release everything the key could have pressed. */
function letGo(code: string) {
  const { bindings } = settings.peek();
  for (const k of [...holds]) if (bindings[k] === code) holds.delete(k);
  const key = keyFor(code);
  if (key) holds.delete(key);
}
function listen(code: string) {
  const key = listening.peek();
  if (typeof key !== 'string') return false;
  if (code === 'Escape') listening.value = undefined;
  else bind(key, code);
  return true;
}
function keyboardOrMouse() {
  if (!padActive.peek()) return;
  stopPad();
  clearStroke();
  reset();
}
function pointer(e: MouseEvent) {
  cursor.x = e.clientX;
  cursor.y = e.clientY;
}
function isFormControl(e: KeyboardEvent) {
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLSelectElement ||
    e.target instanceof HTMLTextAreaElement
  )
    return true;
  return (
    e.target instanceof HTMLButtonElement &&
    (e.code === 'Enter' || e.code === 'Space') &&
    (e.target.matches('.roomLink') || (mapView.peek() && pocket.peek()?.frontier))
  );
}
function voteKeys(e: KeyboardEvent) {
  if (!party.peek()?.proposal || dialog.peek() || chatOpen.peek()) return false;
  if (e.code === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey) {
    const choices = Array.from(document.querySelectorAll<HTMLButtonElement>('.vote button:enabled'));
    if (!choices.length) return false;
    e.preventDefault();
    const current = choices.findIndex((button) => button === document.activeElement);
    const step = e.shiftKey ? -1 : 1;
    const first = e.shiftKey ? choices.length - 1 : 0;
    choices[current < 0 ? first : (current + choices.length + step) % choices.length].focus({
      preventScroll: true,
    });
  }
  return true;
}
const walking: readonly Binding[] = ['forward', 'back', 'left', 'right'];
/** Any game key ends the opening. Only a walking key also does its own job, so nobody readies up by accident. */
function openingKey(e: KeyboardEvent) {
  if (!opening.peek() || page.peek() !== 'play' || dialog.peek()) return false;
  const key = keyFor(e.code);
  if (key === 'pushVoice' || e.metaKey) return false;
  if (!key && !['Escape', 'Enter', 'Space'].includes(e.code)) return false;
  e.preventDefault();
  if (e.repeat) return true;
  skipOpening();
  return !key || !walking.includes(key);
}
export function setupControls() {
  setupTouchControls();
  effect(() => {
    const choice = chosenLoot.value;
    if (choice && !pocket.value?.pickupIds?.includes(choice)) chosenLoot.value = undefined;
  });
  setupMouse();
  document.addEventListener('pointerlockchange', () => {
    captured.value = document.pointerLockElement === canvas;
    if (!captured.value && !padActive.peek() && !touchUI.peek()) reset();
  });
  window.addEventListener('blur', () => {
    keyboardOrMouse();
    release();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
  });
  window.addEventListener('keydown', (e) => {
    if (recovering.peek()) return;
    keyboardOrMouse();
    if (listen(e.code)) {
      e.preventDefault();
      return;
    }
    if (voteKeys(e) || openingKey(e)) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) cancel();
      return;
    }
    if (isFormControl(e) || chatOpen.peek() || dialog.peek()) return;
    if (page.peek() === 'play' && (pocket.peek()?.talkingTo != null || visit.peek())) return;
    const key = keyFor(e.code);
    if (!key) return;
    if (page.peek() !== 'play') {
      if (
        !e.repeat &&
        profile.peek()?.heroes.length &&
        ['inventory', 'skills', 'party', 'help'].includes(key)
      ) {
        e.preventDefault();
        if (quick[key] === page.peek()) back();
        else go(quick[key]);
      }
      return;
    }
    if (!e.metaKey) e.preventDefault();
    if (e.repeat || e.metaKey) return;
    if (transitionMenu(key)) return;
    press(key);
  });
  window.addEventListener('keyup', (e) => {
    letGo(e.code);
  });
  effect(() => {
    const focus = visit.value || pocket.value?.talkingTo != null;
    if (
      recovering.value ||
      party.value?.proposal ||
      page.value !== 'play' ||
      !!dialog.value ||
      chatOpen.value ||
      wheelOpen.value ||
      focus
    )
      release();
    if (focus) {
      setBuild(false);
      decor.value = undefined;
      training.value = false;
      mapView.value = false;
    }
  });
  const obscured = computed(
    () =>
      !!(status.value || party.value?.proposal || snap.value?.bossIntro || opening.value || training.value),
  );
  effect(() => {
    if (obscured.value) resetTouch();
  });
}
function setupTouchControls() {
  setupTouch(canvas, {
    activate() {
      keyboardOrMouse();
      if (document.pointerLockElement) release();
    },
    surface() {
      if (recovering.peek() || dialog.peek() || status.peek() || party.peek()?.proposal) return;
      if (page.peek() !== 'play') return 'orbit';
      if (!allow()) return;
      return mapView.peek() ? (drawing.peek() ? 'draw' : 'map') : 'look';
    },
    press: down,
    look,
    orbit(dx, dy) {
      orbit.yaw += dx * 0.008;
      orbit.pitch = clamp(orbit.pitch + dy * 0.004, -0.55, 0.47);
    },
    point(x, y) {
      cursor.x = x;
      cursor.y = y;
    },
    draw(step) {
      if (step === 'start') startStroke();
      if (step === 'move') extendStroke();
      if (step === 'end') finishStroke();
      if (step === 'cancel') clearStroke();
    },
    tap: collectAt,
    ping() {
      if (allow() && mapView.peek() && !building.peek() && !decor.peek()) ping();
    },
    resize() {
      cursor.x = innerWidth / 2;
      cursor.y = innerHeight / 2;
    },
  });
}
function setupMouse() {
  window.addEventListener('contextmenu', (e) => {
    if (page.peek() === 'play') e.preventDefault();
  });
  let boundMouse = false;
  window.addEventListener(
    'mousedown',
    (e) => {
      if (touchUI.peek()) return;
      keyboardOrMouse();
      const code = 'Mouse' + e.button;
      boundMouse = listen(code);
      if (boundMouse) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // A captured pointer never reaches the page, so the opening cannot hear this click itself.
      if (captured.peek() && skipOpening()) return;
      if (e.target !== canvas && !captured.peek()) return;
      if (page.peek() !== 'play') {
        if (e.button === 0) device.dragging = true;
        return;
      }
      if (!allow()) return;
      pointer(e);
      if (mapView.peek() && drawing.peek() && e.button === 0) {
        startStroke();
        return;
      }
      if (!mapView.peek() && !captured.peek() && !device.pointerLook) {
        if (e.button === 0) void capture();
        else if (e.button === 2 && (building.peek() || decor.peek() || construction.peek())) cancel();
        return;
      }
      const key = keyFor(code);
      if (key) {
        press(key);
        e.preventDefault();
      }
    },
    true,
  );
  window.addEventListener(
    'click',
    (e) => {
      if (boundMouse && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
        boundMouse = false;
      }
    },
    true,
  );
  window.addEventListener('mouseup', (e) => {
    if (touchUI.peek()) return;
    device.dragging = false;
    letGo('Mouse' + e.button);
    finishStroke();
  });
  window.addEventListener('mousemove', (e) => {
    if (touchUI.peek()) return;
    if (e.movementX || e.movementY) keyboardOrMouse();
    if (padActive.peek()) return;
    pointer(e);
    if (page.peek() !== 'play') {
      if (device.dragging) {
        orbit.yaw += e.movementX * 0.008;
        orbit.pitch = clamp(orbit.pitch + e.movementY * 0.004, -0.55, 0.47);
      }
      return;
    }
    if (wheelOpen.peek()) {
      wheelChoice.value =
        Math.floor(
          (Math.atan2(e.clientY - innerHeight / 2, e.clientX - innerWidth / 2) +
            Math.PI / 2 +
            Math.PI / 8 +
            Math.PI * 2) /
            (Math.PI / 4),
        ) % 8;
    }
    if (!allow()) return;
    if (mapView.peek()) {
      extendStroke();
    } else if (captured.peek() || (device.pointerLook && e.buttons === 1))
      look(e.movementX * 0.00235, e.movementY * 0.00235);
  });
  window.addEventListener('wheel', keyboardOrMouse, { passive: true });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (page.peek() === 'play') {
        const info = pocket.peek();
        if (allow() && info?.frontier && fieldWheel(Math.sign(e.deltaY))) return;
        if (
          allow() &&
          !mapView.peek() &&
          !building.peek() &&
          !decor.peek() &&
          (info?.pickupIds?.length ?? 0) > 1
        )
          stepLoot(e.deltaY);
        else rotate(Math.sign(e.deltaY));
      } else orbit.yaw += Math.sign(e.deltaY) * 0.14;
    },
    { passive: false },
  );
}
