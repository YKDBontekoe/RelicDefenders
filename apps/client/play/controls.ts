import { FacilityId } from '../../../packages/content/facilities';
import { RegionId } from '../../../packages/content/ids';
import { signal, effect, computed } from '@preact/signals';
import { castle } from '../../../packages/content/castle';
import { defenses, indoorSiege, priorities, weapons } from '../../../packages/content';
import { decorationIssue, type Decoration } from '../../../packages/progression';
import { clamp, distance2 } from '../../../packages/sim/move';
import {
  mountPoint,
  validatePlacement,
  type Placement,
  validateOperation,
  sellValue,
} from '../../../packages/sim/build';
import type { Input, Player, Snapshot, Tower } from '../../../packages/sim/types';
import { placementProfile, upgrades } from './defensePlacement';
import type { Ghost } from '../render/api';
import {
  act,
  ask,
  back,
  busy,
  canvas,
  captured,
  chatOpen,
  dialog,
  escapeToPlay,
  go,
  graphics,
  localPlayer,
  mapView,
  me,
  openMap,
  orbit,
  storageFilter,
  page,
  party,
  pocket,
  profile,
  snap,
  status,
  toast,
  wheelOpen,
  type Screen,
} from '../store';
import { settings, adjust, bind, padActive, placementButtons, listening, type Binding } from '../settings';
import { gateHeld, navigatePad, readPad, resetNavigation, stopPad } from './pad';
import { resetTouch, setupTouch, touch, touchAim } from './touchControls';
import { safeInsets, touchUI } from './touchViewport';
import { holdAction, touchMapFrame } from './touch';
import { desktopMapFrame } from './labelSpace';
import './pad.css';
import { input, send } from '../net';
import { advanceInputs, scene, type MotionFrame } from './prediction';
import { aimAngles, lockable, selectTarget } from './targeting';
import { voiceFrame } from './voice';
import { soundInput } from './sound';
import type { Shot } from './trigger';
import { reticleShot } from './feedback';
import { approachFrame, dismiss, visit } from './visits';
import { greetPasserby } from './street';

export const building = signal(false);
export const buildSlot = signal(0);
export const snapGrid = signal(false);
export const selectTower = signal<number | undefined>(undefined);
export const moveTower = signal<number | undefined>(undefined);
export const upgradeId = signal<number | undefined>(undefined);
export const reason = signal('');
export const coverage = signal(true),
  heatmap = signal(false),
  drawing = signal(false);
export const decor = signal<{ kind: number; variant: number; id?: string } | undefined>(undefined);
export const interactPrompt = computed(() => {
  const prompt = pocket.value?.prompt;
  // Do not invite players into a new mission while they are placing a defense or furnishing.
  return prompt === castle.siegePrompt && (building.value || decor.value) ? undefined : prompt;
});
export const training = signal(false);
export const practicingUntil = signal(-1);
export const trainingStart = signal({ time: 0, damage: 0 });
export const wheelChoice = signal(0);
export const locked = signal<number | undefined>(undefined);
export const camera = { yaw: 0, pitch: -0.12 };
let focusEnemy: number | undefined;
export const cursor = { x: 0, y: 0 };
export let stroke: { x: number; z: number }[] = [];
export const heroKeys: Binding[] = ['hero1', 'hero2', 'hero3', 'hero4'];
export const castKeys: Binding[] = ['skill1', 'skill2', 'skill3', 'skill4', 'ultimate', 'pet'];
export const slotKeys: Binding[] = ['one', 'two', 'three', 'four'];
const quick: Record<string, Screen> = {
  inventory: 'inventory',
  skills: 'skills',
  party: 'party',
  help: 'help',
};
const holds = new Set<Binding>(),
  pressed = new Set<Binding>();
let dragging = false,
  pointerLook = false,
  lastW = 0,
  aimLatch = false,
  sprintLatch = false;
let yaw = 0;
let localPulse: Shot | undefined;
let ghost: Ghost | undefined, spot: Placement | undefined, decorPoint: Decoration | undefined;
let xAxis = 0,
  zAxis = 0,
  inputFraction = 0;
const padHeld = new Map<number, Binding>();
let padLayer = '';
const allow = () =>
  page.peek() === 'play' &&
  !visit.peek() &&
  pocket.peek()?.talkingTo == null &&
  !chatOpen.peek() &&
  !dialog.peek() &&
  upgradeId.peek() === undefined &&
  !wheelOpen.peek();
const active = (k: Binding) => holds.has(k) || pressed.has(k) || touch.active(k);
export const aiming = () => touchAim.peek() || (settings.peek().toggleAim ? aimLatch : active('aim'));
const pointerFree = () => mapView.peek() || !allow();
export const choices = [
  'Ready',
  'Build',
  'Tactical map',
  'Hero deck',
  'Ultimate',
  'Pet',
  'Party',
  'Settings',
];
export function pickWheel(i: number) {
  wheelOpen.value = false;
  if (i === 3) {
    const p = localPlayer();
    if (p) send({ type: 'switch', slot: (p.active + 1) % p.deck.length });
  } else if (i === 7) go('settings');
  else down((['ready', 'build', 'map', 'hero1', 'ultimate', 'pet', 'party'] as Binding[])[i]);
}
function reset() {
  resetTouch();
  stroke = [];
  holds.clear();
  pressed.clear();
  padHeld.clear();
  xAxis = zAxis = 0;
  dragging = pointerLook = false;
  sprintLatch = aimLatch = false;
}
export function ready() {
  const s = snap.peek(),
    p = localPlayer(s);
  if (s?.bossIntro) {
    send({ type: 'skip' });
    return;
  }
  if (s?.phase !== 'prep' || !p) return;
  send({ type: 'ready', wave: s.wave, choice: !p.ready });
}
function release() {
  if (document.pointerLockElement) document.exitPointerLock();
  reset();
}
export async function capture() {
  if (touchUI.peek() || padActive.peek() || document.pointerLockElement === canvas || pointerFree()) return;
  try {
    await canvas.requestPointerLock();
  } catch {
    pointerLook = true;
    toast('Drag to look or click to capture the pointer.');
  }
}
export function setBuild(on: boolean) {
  const s = snap.peek();
  if (on && (s?.activity ?? s?.config.mode) === 1) {
    toast('Survival is weapons only.', true);
    return;
  }
  if (building.peek() !== on && touchUI.peek()) {
    resetTouch();
    stroke = [];
    drawing.value = false;
  }
  building.value = on;
  ghost = spot = undefined;
  selectTower.value = moveTower.value = undefined;
  if (on) {
    yaw = camera.yaw;
    decor.value = undefined;
    locked.value = undefined;
  }
  reason.value = '';
}
export function toggleMap() {
  release();
  mapView.value = !mapView.peek();
  drawing.value = false;
  stroke = [];
  cursor.x = innerWidth * 0.5;
  cursor.y = innerHeight * 0.5;
  if (mapView.peek() && snap.peek()?.phase === 'combat') setBuild(false);
}
export function slot(n: number) {
  if (building.peek()) {
    buildSlot.value = n;
    moveTower.value = selectTower.value = undefined;
    return;
  }
  if (n < 2) send({ type: 'weapon', slot: n });
}
export function cast(n: number) {
  const s = snap.peek();
  if ((s?.activity ?? s?.config.mode) === 1) {
    toast('Survival is weapons only.');
    return;
  }
  if (!building.peek() && !decor.peek()) send({ type: 'cast', slot: n });
}
export function operation(key: Binding) {
  const s = snap.peek(),
    p = localPlayer(s);
  const t = s?.towers.find((t) => t.id === selectTower.peek());
  if (!t || !p || !s) {
    toast('Point at a defense first.');
    return;
  }
  const error = validateOperation(s, p, t);
  if (error) {
    toast(error, true);
    return;
  }
  const id = t.id;
  if (key === 'reload') send({ type: 'repair', id });
  if (key === 'target') send({ type: 'target', id, priority: (t.priority + 1) % priorities.length });
  if (key === 'sell')
    ask(
      'Sell ' + defenses[t.kind].name + '?',
      'Recover ' + sellValue(t) + ' mana and ' + defenses[t.kind].du + ' DU.',
      'Sell',
      () => send({ type: 'sell', id }),
    );
  if (key === 'relocate') {
    moveTower.value = id;
    selectTower.value = undefined;
    yaw = t.yaw;
  }
  if (key === 'upgrade') {
    if (t.tier === 2 || t.tier === 4) {
      release();
      upgradeId.value = id;
    } else send({ type: 'upgrade', id, tier: t.tier });
  }
}
export function cancel() {
  if (dialog.peek() || listening.peek() != null) {
    back();
    return;
  }
  if (page.peek() !== 'play') {
    back();
    return;
  }
  if (chatOpen.peek()) {
    chatOpen.value = false;
    return;
  }
  if (visit.peek()) {
    visit.value = undefined;
    return;
  }
  if (pocket.peek()?.talkingTo != null) {
    dismiss();
    return;
  }
  if (upgradeId.peek() != null) {
    upgradeId.value = undefined;
    return;
  }
  if (wheelOpen.peek()) {
    wheelOpen.value = false;
    return;
  }
  if (training.peek()) {
    training.value = false;
    return;
  }
  if (moveTower.peek() !== undefined) {
    moveTower.value = undefined;
    return;
  }
  if (decor.peek()) {
    decor.value = undefined;
    return;
  }
  if (drawing.peek()) {
    drawing.value = false;
    stroke = [];
    return;
  }
  if (building.peek()) {
    setBuild(false);
    return;
  }
  if (mapView.peek()) {
    toggleMap();
    return;
  }
  back();
}
export function facility(n: number) {
  if (pocket.peek()?.talkingTo !== n) return;
  if (n === FacilityId.TrainingGrounds || n === FacilityId.DefenseWorkshop) {
    dismiss();
    escapeToPlay();
    training.value = true;
    release();
    if (n === FacilityId.DefenseWorkshop) setBuild(true);
    return;
  }
  const route: Screen[] = [
    'party',
    'forge',
    'skills',
    'runes',
    'play',
    'pets',
    'challenges',
    'inventory',
    'world',
    'market',
    'inventory',
    'play',
  ];
  if (n === FacilityId.Vault || n === FacilityId.Armory) storageFilter.value = n === FacilityId.Vault ? 3 : 2;
  if (route[n]) go(route[n]);
}
export function placeDecoration(kind: number, variant: number, id?: string) {
  setBuild(false);
  yaw = id ? (me().home.decor.find((d) => d.id === id)?.yaw ?? 0) : 0;
  escapeToPlay();
  decor.value = { kind, variant, id };
  if (!mapView.peek()) toggleMap();
}
function place() {
  if (reason.peek()) {
    toast(reason.peek(), true);
    return;
  }
  if (decor.peek()) {
    if (!decorPoint) return;
    const { id, ...rest } = decorPoint;
    void act({ type: 'decorate', decor: id ? { id, ...rest } : rest }, 'Decoration placed').then((result) => {
      if (result) decor.value = undefined;
    });
    return;
  }
  if (selectTower.peek() != null) {
    operation('upgrade');
    return;
  }
  if (!spot) return;
  const { x, y, z, surface } = spot;
  if (spot.id != null) {
    send({ type: 'move', id: spot.id, x, y, z, yaw: spot.yaw, surface });
    moveTower.value = undefined;
  } else send({ type: 'place', x, y, z, slot: spot.slot, yaw: spot.yaw, surface });
}
function pointAtCursor() {
  const r = graphics.peek();
  return mapView.peek() ? r?.aim(cursor.x, cursor.y) : r?.aim();
}
function ping() {
  const hit = pointAtCursor();
  if (hit) send({ type: 'ping', x: hit.x, z: hit.z });
}
function down(key: Binding) {
  const s = snap.peek();
  if (!s || !allow()) return;
  const b = building.peek(),
    map = mapView.peek();
  if (key === 'use' && !b && !map && !decor.peek() && s.phase === 'fortress') {
    // Open on a new press, never on a held key carried in from another interaction.
    const prompt = interactPrompt.peek();
    if (prompt === castle.siegePrompt) {
      openMap(0, indoorSiege);
      return;
    }
    if (!prompt) greetPasserby(s);
  }
  if (quick[key]) {
    go(quick[key]);
    return;
  }
  if (
    s.phase === 'fortress' &&
    !b &&
    !map &&
    !decor.peek() &&
    (castKeys.includes(key) ||
      slotKeys.includes(key) ||
      heroKeys.includes(key) ||
      ['fire', 'alt', 'aim', 'reload'].includes(key))
  )
    practicingUntil.value = s.tick + 114;
  if (key === 'map') {
    toggleMap();
    return;
  }
  if (key === 'wheel') {
    release();
    wheelChoice.value = padActive.peek() ? 7 : 0;
    wheelOpen.value = true;
    return;
  }
  if (key === 'chat') {
    release();
    chatOpen.value = true;
    return;
  }
  if (key === 'build') {
    if (map && s.phase === 'combat') {
      toast('Build on site during a wave.');
      return;
    }
    setBuild(!b);
    return;
  }
  if (key === 'ready') {
    ready();
    return;
  }
  if (key === 'ping') {
    ping();
    return;
  }
  if (key === 'alt' && (b || decor.peek() || map)) {
    cancel();
    return;
  }
  if (key === 'fire' && (b || decor.peek())) {
    place();
    return;
  }
  if (key === 'fire' && map) {
    ping();
    return;
  }
  if (key === 'shoulder') {
    adjust({ shoulder: settings.peek().shoulder === 1 ? -1 : 1 });
    return;
  }
  if (key === 'aim' && settings.peek().toggleAim) aimLatch = !aimLatch;
  if (key === 'sprint' && settings.peek().toggleSprint) sprintLatch = !sprintLatch;
  if (key === 'lock') {
    const p = localPlayer(s);
    if (p) locked.value = locked.peek() === undefined ? closestEnemy(s, p) : undefined;
    return;
  }
  if (key === 'forward') {
    const now = performance.now();
    if (now - lastW < 210) pressed.add('dodge');
    lastW = now;
  }
  if (heroKeys.includes(key)) {
    send({ type: 'switch', slot: heroKeys.indexOf(key) });
    return;
  }
  if (slotKeys.includes(key)) {
    slot(slotKeys.indexOf(key));
    return;
  }
  if (castKeys.includes(key)) {
    if (!map) cast(castKeys.indexOf(key));
    return;
  }
  if ((b || decor.peek()) && key === 'snap') {
    snapGrid.value = !snapGrid.peek();
    return;
  }
  if ((b || decor.peek()) && key === 'rotate') {
    rotate(1);
    return;
  }
  if (b && ['upgrade', 'target', 'sell', 'reload', 'relocate'].includes(key)) {
    operation(key);
    return;
  }
}
export function interactOnce() {
  if (!allow()) return;
  pressed.add('use');
  down('use');
}
export function touchAction(key: Binding) {
  if (!allow()) return;
  if (key === 'aim') {
    touchAim.value = !touchAim.peek();
    return;
  }
  const locking = key === 'lock' && locked.peek() === undefined;
  if (holdAction(key) && !building.peek() && !decor.peek() && !mapView.peek()) pressed.add(key);
  down(key);
  if (locking && locked.peek() === undefined) toast('No enemy in sight.');
}
function press(k: Binding) {
  if (holds.has(k)) return;
  holds.add(k);
  pressed.add(k);
  down(k);
}
function closestEnemy(s: Snapshot, p: Player) {
  const renderer = graphics.peek();
  return renderer && selectTarget(s.enemies, p, camera, renderer.lineOfSight)?.id;
}
function rotate(dir: number) {
  if (building.peek() || decor.peek()) yaw += dir * (snapGrid.peek() ? Math.PI / 4 : Math.PI / 12);
  else adjust({ distance: clamp(settings.peek().distance + dir * 0.4, 1.8, 9.5) });
}
function look(x: number, y: number) {
  const opts = settings.peek(),
    factor = aiming() ? 0.62 : 1;
  camera.yaw += x * opts.sensitivity * factor;
  camera.pitch = clamp(camera.pitch - y * opts.vertical * (opts.invert ? -1 : 1) * factor, -1.5, 1.5);
  locked.value = undefined;
}
function keyFor(code: string): Binding | undefined {
  const bindings = settings.peek().bindings;
  const key = (Object.keys(bindings) as Binding[]).find((k) => bindings[k] === code);
  if (key) return key;
  if (code === 'Mouse3') return 'dodge';
  if (code === 'Mouse4') return 'aim';
  if (code === 'KeyN') return undefined;
  if (/^Numpad[1-4]$/.test(code)) return heroKeys[+code.slice(-1) - 1];
  return undefined;
}
function listen(code: string) {
  const key = listening.peek();
  if (typeof key !== 'string') return false;
  if (code === 'Escape') listening.value = undefined;
  else bind(key, code);
  return true;
}
function startStroke() {
  const p = pointAtCursor();
  if (p) stroke = [{ x: p.x, z: p.z }];
}
function extendStroke() {
  if (stroke.length && stroke.length < 32) {
    const hit = pointAtCursor();
    if (hit && distance2(stroke.at(-1)!, hit) > 0.6) stroke.push({ x: hit.x, z: hit.z });
  }
}
function finishStroke() {
  if (stroke.length > 1) send({ type: 'draw', points: stroke });
  stroke = [];
}
function keyboardOrMouse() {
  if (!padActive.peek()) return;
  stopPad();
  stroke = [];
  reset();
}
function pointer(e: MouseEvent) {
  cursor.x = e.clientX;
  cursor.y = e.clientY;
}
export function setupControls() {
  setupTouch(canvas, {
    activate() {
      keyboardOrMouse();
      if (document.pointerLockElement) release();
    },
    surface() {
      if (dialog.peek() || status.peek() || party.peek()?.proposal) return;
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
      if (step === 'cancel') stroke = [];
    },
    ping() {
      if (allow() && mapView.peek() && !building.peek() && !decor.peek()) ping();
    },
    resize() {
      cursor.x = innerWidth / 2;
      cursor.y = innerHeight / 2;
    },
  });
  window.addEventListener('rd-run', () => {
    release();
    setBuild(false);
    decor.value = undefined;
    training.value = false;
    practicingUntil.value = -1;
    locked.value = undefined;
    camera.pitch = -0.12;
    camera.yaw = 0;
    inputFraction = 0;
    localPulse = undefined;
    cursor.x = innerWidth * 0.5;
    cursor.y = innerHeight * 0.5;
  });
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
    keyboardOrMouse();
    if (listen(e.code)) {
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) cancel();
      return;
    }
    const form =
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLTextAreaElement;
    if (form || chatOpen.peek() || dialog.peek()) return;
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
    const key = keyFor(e.code);
    if (key) holds.delete(key);
  });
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
      if (e.target !== canvas && !captured.peek()) return;
      if (page.peek() !== 'play') {
        if (e.button === 0) dragging = true;
        return;
      }
      if (!allow()) return;
      pointer(e);
      if (mapView.peek() && drawing.peek() && e.button === 0) {
        startStroke();
        return;
      }
      if (!mapView.peek() && !captured.peek() && !pointerLook) {
        if (e.button === 0) void capture();
        else if (e.button === 2 && (building.peek() || decor.peek())) cancel();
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
    dragging = false;
    const b = keyFor('Mouse' + e.button);
    if (b) holds.delete(b);
    finishStroke();
  });
  window.addEventListener('mousemove', (e) => {
    if (touchUI.peek()) return;
    if (e.movementX || e.movementY) keyboardOrMouse();
    if (padActive.peek()) return;
    pointer(e);
    if (page.peek() !== 'play') {
      if (dragging) {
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
    } else if (captured.peek() || (pointerLook && e.buttons === 1))
      look(e.movementX * 0.00235, e.movementY * 0.00235);
  });
  window.addEventListener('wheel', keyboardOrMouse, { passive: true });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (page.peek() === 'play') rotate(Math.sign(e.deltaY));
      else orbit.yaw += Math.sign(e.deltaY) * 0.14;
    },
    { passive: false },
  );
  effect(() => {
    const focus = visit.value || pocket.value?.talkingTo != null;
    if (page.value !== 'play' || !!dialog.value || chatOpen.value || wheelOpen.value || focus) release();
    if (focus) {
      setBuild(false);
      decor.value = undefined;
      training.value = false;
      mapView.value = false;
    }
  });
  const obscured = computed(
    () => !!(status.value || party.value?.proposal || snap.value?.bossIntro || training.value),
  );
  effect(() => {
    if (obscured.value) resetTouch();
  });
}
function transitionMenu(key: Binding) {
  if (upgradeId.peek() != null) {
    if (slotKeys.includes(key)) branch(slotKeys.indexOf(key));
    return true;
  }
  if (wheelOpen.peek()) {
    if (key === 'wheel') wheelOpen.value = false;
    else if (key === 'ready' || key === 'fire') pickWheel(wheelChoice.peek());
    return true;
  }
  return false;
}
export function branch(i: number) {
  const t = snap.peek()?.towers.find((t) => t.id === upgradeId.peek());
  if (t && i < upgrades(t).length) send({ type: 'upgrade', id: t.id, tier: t.tier, branch: i });
  upgradeId.value = undefined;
}
function controllerLayer() {
  if (busy.peek() || status.peek()) return 'busy';
  if (listening.peek() != null) return 'listening';
  if (dialog.peek()) return 'modal';
  if (party.peek()?.proposal) return 'vote';
  if (page.peek() !== 'play') return page.peek();
  if (visit.peek()) return 'visit';
  if (pocket.peek()?.talkingTo != null) return 'conversation';
  if (chatOpen.peek()) return 'chat';
  if (upgradeId.peek() != null) return 'upgrade';
  if (wheelOpen.peek()) return 'wheel';
  if (training.peek()) return 'training';
  if (mapView.peek()) return 'map';
  if (localPlayer(snap.peek())?.state === 'extracted') return 'extracted';
  if (building.peek() || decor.peek()) return 'placement';
  return 'play';
}
function gamepadFrame(dt: number) {
  const prior = padActive.peek();
  const pad = readPad();
  if (!pad) {
    if (prior) {
      reset();
      stroke = [];
    }
    return;
  }
  const layer = controllerLayer();
  const pauseShortcut = pad.held[8] && pad.held[9] && (pad.pressed.includes(8) || pad.pressed.includes(9));
  gateHeld(pad, pad.fresh || layer !== padLayer);
  if (pad.fresh || layer !== padLayer) {
    if (pad.fresh) release();
    else reset();
    resetNavigation();
    stroke = [];
    padLayer = layer;
  }
  if (layer === 'busy') return;
  const { axes, pressed, held, released } = pad;
  const keys = settings.peek().pad;
  for (const i of released) {
    const original = padHeld.get(i);
    if (original) holds.delete(original);
    padHeld.delete(i);
  }
  if (pauseShortcut && ['play', 'wheel', 'map', 'placement'].includes(layer)) {
    wheelOpen.value = false;
    go('pause');
    return;
  }
  if (layer === 'listening' || layer === 'visit') {
    if (pressed.includes(1)) cancel();
    return;
  }
  if (layer === 'wheel') {
    if (pressed.includes(1) || pressed.includes(9)) {
      cancel();
      return;
    }
    if (pressed.includes(3)) {
      wheelOpen.value = false;
      go('pause');
      return;
    }
    if (pressed.includes(8)) {
      pickWheel(2);
      return;
    }
    const x = Number(held[15]) - Number(held[14]) || axes[0] || axes[2];
    const y = Number(held[13]) - Number(held[12]) || axes[1] || axes[3];
    if (Math.hypot(x, y) > 0.45)
      wheelChoice.value = Math.round((Math.atan2(y, x) + Math.PI * 2.5) / (Math.PI / 4)) % 8;
    if (pressed.includes(4)) wheelChoice.value = (wheelChoice.peek() + 7) % 8;
    if (pressed.includes(5)) wheelChoice.value = (wheelChoice.peek() + 1) % 8;
    if (pressed.includes(0) || pressed.includes(7)) pickWheel(wheelChoice.peek());
    return;
  }
  if (layer === 'map') {
    if (pressed.includes(8)) {
      toggleMap();
      return;
    }
    if (pressed.includes(2)) {
      down('build');
      return;
    }
    if (pressed.includes(9)) {
      down('wheel');
      return;
    }
    const placeMode = building.peek() || !!decor.peek();
    cursor.x = clamp(cursor.x + axes[2] * dt * 0.95, 0, innerWidth);
    cursor.y = clamp(cursor.y + axes[3] * dt * 0.95, 0, innerHeight);
    if (pressed.includes(1)) {
      cancel();
      return;
    }
    if (building.peek() && !drawing.peek()) {
      const chosen = placementButtons.findIndex((i) => pressed.includes(i));
      if (chosen >= 0) slot(chosen);
      if (placementButtons.some((i) => held[i])) return;
    }
    if (pressed.includes(7)) {
      if (drawing.peek()) startStroke();
      else down('fire');
    }
    if (drawing.peek() && held[7]) extendStroke();
    if (released.includes(7)) finishStroke();
    if (placeMode && pressed.includes(6)) rotate(1);
    navigatePad(pad, cancel, dt, true);
    return;
  }
  if (layer !== 'play' && layer !== 'placement') {
    navigatePad(pad, cancel, dt);
    return;
  }
  xAxis = axes[0];
  zAxis = -axes[1];
  if (axes[2] || axes[3]) look(axes[2] * dt * 0.0026, axes[3] * dt * 0.0026);
  for (const i of pressed) {
    if (layer === 'placement') {
      if (i === 1) {
        cancel();
        return;
      }
      if (i === 6) {
        rotate(1);
        continue;
      }
      if (i === 7) {
        down('fire');
        continue;
      }
      if (placementButtons.includes(i)) {
        slot(placementButtons.indexOf(i));
        continue;
      }
    }
    const key = keys[i];
    if (key) {
      padHeld.set(i, key);
      press(key);
      if (controllerLayer() !== layer) return;
    }
  }
}
export const placementPreview = () => ghost;
function preview(s: Snapshot, p: Player) {
  const r = graphics.peek()!;
  ghost = undefined;
  spot = undefined;
  decorPoint = undefined;
  if (!building.peek() && !decor.peek()) return;
  const map = mapView.peek(),
    hit = pointAtCursor();
  const x = map ? cursor.x : innerWidth / 2,
    y = map ? cursor.y : innerHeight / 2;
  let selected: Tower | undefined;
  let best = map ? (touchUI.peek() ? 12 : 18) : touchUI.peek() ? 24 : 38;
  if (!decor.peek() && moveTower.peek() == null)
    for (const t of s.towers) {
      const q = r.project(t.x, t.y + (map ? 0 : 0.85), t.z);
      const distance = Math.hypot(q.x - x, q.y - y);
      if (q.visible && distance < best) {
        best = distance;
        selected = t;
      }
    }
  selectTower.value = selected?.id;
  if (selected) {
    reason.value = validateOperation(s, p, selected) || '';
    return;
  }
  if (!hit) {
    reason.value = 'Aim at a building surface';
    return;
  }
  const placement = mountPoint(scene(s), hit, yaw, snapGrid.peek());
  const d = decor.peek();
  if (d) {
    decorPoint = { ...d, id: d.id ?? '', ...placement, yaw };
    reason.value = decorationIssue(me(), decorPoint);
    return;
  }
  const slot = buildSlot.peek();
  const move = moveTower.peek();
  const moving = move == null ? undefined : s.towers.find((t) => t.id === move);
  const kind = moving?.kind ?? p.deck[p.active].defenses[slot];
  spot = { ...placement, slot, surface: hit.surface, id: move };
  const furnishings = s.map === RegionId.Headquarters ? party.peek()?.home?.home.decor : undefined;
  reason.value = validatePlacement(scene(s), s, p, spot, pocket.peek()?.costs, furnishings) || '';
  const def = defenses[kind];
  if (def)
    ghost = {
      ...placement,
      ...placementProfile(kind, pocket.peek()?.placement?.[slot], moving),
      valid: !reason.peek(),
      surface: hit.surface,
    };
}
function frameInput(live: boolean): Omit<Input, 'seq'> {
  const { yaw, pitch } = camera;
  if (!live || mapView.peek()) return { x: 0, z: 0, yaw, pitch };
  const shoot = !building.peek() && !decor.peek();
  const fire = shoot && active('fire'),
    alt = shoot && active('alt');
  const aim = focusEnemy === undefined && (fire || alt || aiming()) ? graphics.peek()?.fireAim() : undefined;
  const options = settings.peek();
  const frame: Omit<Input, 'seq'> = {
    yaw: aim?.yaw ?? yaw,
    pitch: clamp(aim?.pitch ?? pitch, -1.56, 1.56),
    x: clamp(+active('right') - +active('left') + xAxis + touch.stick.x, -1, 1),
    z: clamp(+active('forward') - +active('back') + zAxis + touch.stick.z, -1, 1),
    fire,
    alt,
    sprint: touch.stick.sprint || (options.toggleSprint ? sprintLatch : active('sprint')),
    aim: aiming(),
    slide: active('slide'),
    jump: active('jump'),
    dodge: active('dodge'),
    interact: active('use'),
    reload: shoot && active('reload'),
  };
  const move = pocket.peek()?.mobility.find((k) => active(k));
  if (move) frame.moveSkill = move;
  return frame;
}
export function controlsFrame(s: Snapshot | undefined, dt: number): MotionFrame | undefined {
  focusEnemy = undefined;
  approachFrame(s, camera);
  gamepadFrame(dt);
  voiceFrame((holds.has('pushVoice') || touch.held('pushVoice')) && document.hasFocus());
  if (!s || s.phase === 'victory' || s.phase === 'defeat') {
    inputFraction = 0;
    return;
  }
  const live = allow(),
    p = localPlayer(s);
  if (!p || p.state === 'extracted' || !graphics.peek()) return;
  if (live) {
    preview(s, p);
    const h = p.deck[p.active],
      gun = weapons[h.weapons[h.weapon]];
    const sight = graphics.peek()!.lineOfSight;
    const target = locked.peek();
    if (!building.peek() && !mapView.peek() && !decor.peek()) {
      const enemy =
        target !== undefined
          ? s.enemies.find((e) => e.id === target && lockable(e, p, sight))
          : settings.peek().autoLock && gun.melee
            ? selectTarget(s.enemies, p, camera, sight, true)
            : undefined;
      if (!enemy) locked.value = undefined;
      else {
        focusEnemy = enemy.id;
        Object.assign(camera, aimAngles(p, enemy));
      }
    }
  }
  const due = advanceInputs(inputFraction, dt);
  inputFraction = due.fraction;
  for (let i = 0; i < due.count; i++) {
    const sent = input(frameInput(live));
    const event = sent && soundInput(s, p, sent);
    if (event?.kind === 'shot') {
      localPulse = event;
      reticleShot(event.weapon, event.alt, event.charge, event.interval);
      if (s.phase === 'fortress') practicingUntil.value = s.tick + 114;
    }
    pressed.clear();
    touch.advance();
  }
  // Sample the unsent part of this display frame without queuing a command
  // or consuming a key press. It drives both the avatar and its camera.
  return { fraction: inputFraction, input: frameInput(live), focusEnemy };
}
export const tacticalGap = signal(0);

export function consumeView(frame: Snapshot) {
  const pose = localPlayer(frame) ?? camera;
  const pulse = localPulse;
  localPulse = undefined;
  return {
    talkingTo: page.peek() === 'play' ? (pocket.peek()?.talkingTo ?? undefined) : undefined,
    yaw: pose.yaw,
    pitch: pose.pitch,
    overhead: mapView.peek(),
    mapFrame: !mapView.peek()
      ? undefined
      : touchUI.peek()
        ? touchMapFrame(innerWidth, innerHeight, safeInsets, building.peek() || !!decor.peek())
        : desktopMapFrame(innerWidth, innerHeight, tacticalGap.peek(), settings.peek().hud),
    building: building.peek(),
    ghost,
    selectedTower: selectTower.peek(),
    showCoverage: mapView.peek() && coverage.peek(),
    aiming: aiming(),
    focusEnemy,
    firing: !!pulse,
    fireSequence: pulse?.seq,
    fireAlt: pulse?.alt,
    fireCharge: pulse?.charge,
    fireInterval: pulse?.interval,
    decorPreview: decorPoint && { ...decorPoint, valid: !reason.peek() },
  };
}
