import { signal, effect } from '@preact/signals';
import {
  branches,
  defenses,
  evolutions,
  priorities,
  supportBranches,
  supportDefenses,
  supportEvolutions,
  weapons,
} from '../../../packages/content';
import { decorationIssue, type Decoration } from '../../../packages/progression';
import { clamp, dist2, distance2 } from '../../../packages/sim/move';
import {
  mountPoint,
  validatePlacement,
  type Placement,
  validateOperation,
  sellValue,
} from '../../../packages/sim/build';
import type { Input, Player, Snapshot, Tower } from '../../../packages/sim/types';
import type { Ghost } from '../render/api';
import {
  act,
  ask,
  back,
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
  orbit,
  storageFilter,
  page,
  pocket,
  profile,
  snap,
  toast,
  wheelOpen,
  type Screen,
} from '../store';
import { settings, adjust, bind, gamepad, listening, type Binding } from '../settings';
import { input, send } from '../net';
import { scene } from './prediction';
import { voiceFrame } from './voice';
import { approachFrame, dismiss, visit } from './visits';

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
export const decorSelected = signal<string | undefined>(undefined);
export const training = signal(false);
export const practicingUntil = signal(-1);
export const trainingStart = signal({ time: 0, damage: 0 });
export const wheelChoice = signal(0);
export const locked = signal<number | undefined>(undefined);
export const camera = { yaw: 0, pitch: -0.12 };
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
let yaw = 0,
  fireAt = 0,
  localPulse = false;
let ghost: Ghost | undefined, spot: Placement | undefined, decorPoint: Decoration | undefined;
let xAxis = 0,
  zAxis = 0,
  delay = 0,
  lastPad = '',
  padFired = 0;
let padDown: boolean[] = [];
const allow = () =>
  page.peek() === 'play' &&
  !visit.peek() &&
  pocket.peek()?.talkingTo == null &&
  !chatOpen.peek() &&
  !dialog.peek() &&
  upgradeId.peek() === undefined &&
  !wheelOpen.peek();
const active = (k: Binding) => holds.has(k) || pressed.has(k);
export const aiming = () => (settings.peek().toggleAim ? aimLatch : active('aim'));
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
  holds.clear();
  pressed.clear();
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
  if (document.pointerLockElement === canvas || pointerFree()) return;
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
export function upgrades(t: Tower) {
  const support = supportDefenses.includes(t.kind);
  return t.tier === 2 ? (support ? supportBranches : branches) : support ? supportEvolutions : evolutions;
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
  if (n === 4 || n === 11) {
    dismiss();
    escapeToPlay();
    training.value = true;
    release();
    if (n === 11) setBuild(true);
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
  if (n === 10 || n === 7) storageFilter.value = n === 10 ? 3 : 2;
  if (route[n]) go(route[n]);
}
export function placeDecoration(kind: number, variant: number, id?: string) {
  setBuild(false);
  yaw = 0;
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
  if (allow()) pressed.add('use');
}
function press(k: Binding) {
  if (holds.has(k)) return;
  holds.add(k);
  pressed.add(k);
  down(k);
}
function closestEnemy(s: Snapshot, p: Player) {
  return s.enemies
    .filter((e) => !e.hidden && dist2(e, p) < 18 * 18)
    .sort((a, b) => dist2(a, p) - dist2(b, p))[0]?.id;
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
function pointer(e: MouseEvent) {
  cursor.x = e.clientX;
  cursor.y = e.clientY;
}
export function setupControls() {
  window.addEventListener('rd-run', () => {
    release();
    setBuild(false);
    decor.value = undefined;
    training.value = false;
    practicingUntil.value = -1;
    locked.value = undefined;
    camera.pitch = -0.12;
    camera.yaw = 0;
    delay = fireAt = 0;
    cursor.x = innerWidth * 0.5;
    cursor.y = innerHeight * 0.5;
  });
  document.addEventListener('pointerlockchange', () => {
    captured.value = document.pointerLockElement === canvas;
    if (!captured.value) reset();
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
  });
  window.addEventListener('keydown', (e) => {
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
  window.addEventListener(
    'mousedown',
    (e) => {
      const code = 'Mouse' + e.button;
      if (listen(code)) {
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
  window.addEventListener('mouseup', (e) => {
    dragging = false;
    const b = keyFor('Mouse' + e.button);
    if (b) holds.delete(b);
    if (stroke.length > 1) send({ type: 'draw', points: stroke });
    stroke = [];
  });
  window.addEventListener('mousemove', (e) => {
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
      if (stroke.length && stroke.length < 32) {
        const hit = pointAtCursor();
        if (hit && distance2(stroke.at(-1)!, hit) > 0.6) stroke.push({ x: hit.x, z: hit.z });
      }
    } else if (captured.peek() || (pointerLook && e.buttons === 1))
      look(e.movementX * 0.00235, e.movementY * 0.00235);
  });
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
function focusPad(dx: number, dy: number) {
  const root = document.querySelector('.modal') ?? document;
  const items = [
    ...root.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled)'),
  ].filter((e) => e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== 'hidden');
  const current = document.activeElement as HTMLElement;
  if (!items.includes(current)) {
    items[0]?.focus();
    return;
  }
  const { x, y, width, height } = current.getBoundingClientRect();
  let best: HTMLElement | undefined,
    score = Infinity;
  for (const el of items) {
    if (el === current) continue;
    const r = el.getBoundingClientRect(),
      rx = r.x + r.width * 0.5 - (x + width * 0.5),
      ry = r.y + r.height * 0.5 - (y + height * 0.5),
      dot = rx * dx + ry * dy;
    const cost = Math.hypot(rx, ry) + 2.4 * Math.abs(rx * dy - ry * dx);
    if (dot > 3 && cost < score) {
      score = cost;
      best = el;
    }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest' });
}
function gamepadFrame(dt: number) {
  const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
  if (!pad) {
    if (lastPad) {
      reset();
      gamepad.value = lastPad = '';
      padDown = [];
    }
    return;
  }
  const o = settings.peek();
  if (lastPad !== pad.id) {
    lastPad = pad.id;
    gamepad.value = pad.id;
  }
  const axis = (i: number) => (Math.abs(pad.axes[i] || 0) < o.deadzone ? 0 : pad.axes[i] || 0);
  const moving = allow() && !training.peek(),
    dtScale = dt * 0.0026;
  if (moving) {
    xAxis = axis(0);
    zAxis = -axis(1);
    if (mapView.peek()) {
      cursor.x = clamp(cursor.x + axis(2) * dt * 0.95, 0, innerWidth);
      cursor.y = clamp(cursor.y + axis(3) * dt * 0.95, 0, innerHeight);
    } else if (axis(2) || axis(3)) look(axis(2) * dtScale, axis(3) * dtScale);
  } else if (page.peek() === 'play' && wheelOpen.peek() && (axis(0) || axis(1))) {
    wheelChoice.value = Math.round((Math.atan2(axis(1), axis(0)) + Math.PI * 2.5) / (Math.PI / 4)) % 8;
  } else if (performance.now() - padFired > 190 && Math.max(Math.abs(axis(0)), Math.abs(axis(1))) > 0.52) {
    padFired = performance.now();
    const horiz = Math.abs(axis(0)) > Math.abs(axis(1));
    focusPad(horiz ? Math.sign(axis(0)) : 0, horiz ? 0 : Math.sign(axis(1)));
  }
  pad.buttons.forEach((v, i) => {
    const on = v.pressed;
    if (!!padDown[i] === on) return;
    padDown[i] = on;
    const key = o.pad[i];
    if (!on) {
      if (key) holds.delete(key);
      return;
    }
    if (moving && key) {
      if (building.peek() && [4, 5, 13, 14].includes(i)) {
        slot([4, 5, 13, 14].indexOf(i));
        return;
      }
      if (building.peek() && i === 1) {
        cancel();
        return;
      }
      press(key);
    } else if (i === 0) {
      if (wheelOpen.peek()) pickWheel(wheelChoice.peek());
      else (document.activeElement as HTMLElement)?.click?.();
    } else if (i === 1 || i === 9) cancel();
    else if (i >= 12 && i <= 15) focusPad(i === 14 ? -1 : i === 15 ? 1 : 0, i === 12 ? -1 : i === 13 ? 1 : 0);
  });
}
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
  let best = map ? 18 : 38;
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
  const kind = s.towers.find((t) => t.id === move)?.kind ?? p.deck[p.active].defenses[slot];
  spot = { ...placement, slot, surface: hit.surface, id: move };
  reason.value = validatePlacement(scene(s), s, p, spot, pocket.peek()?.costs) || '';
  const def = defenses[kind];
  if (def)
    ghost = {
      ...placement,
      kind,
      valid: !reason.peek(),
      range: def.range,
      arc: (def.arc * Math.PI) / 180,
      surface: hit.surface,
    };
}
function frameInput(live: boolean): Omit<Input, 'seq'> {
  const { yaw, pitch } = camera;
  if (!live || mapView.peek()) return { x: 0, z: 0, yaw, pitch };
  const shoot = !building.peek() && !decor.peek();
  const fire = shoot && active('fire'),
    alt = shoot && active('alt');
  const aim = fire || alt || aiming() ? graphics.peek()?.fireAim() : undefined;
  const options = settings.peek();
  const frame: Omit<Input, 'seq'> = {
    yaw: aim?.yaw ?? yaw,
    pitch: clamp(aim?.pitch ?? pitch, -1.56, 1.56),
    x: clamp(+active('right') - +active('left') + xAxis, -1, 1),
    z: clamp(+active('forward') - +active('back') + zAxis, -1, 1),
    fire,
    alt,
    sprint: options.toggleSprint ? sprintLatch : active('sprint'),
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
export function controlsFrame(s: Snapshot | undefined, dt: number) {
  approachFrame(s, camera);
  gamepadFrame(dt);
  voiceFrame(holds.has('pushVoice') && document.hasFocus());
  if (!s || s.phase === 'victory' || s.phase === 'defeat') {
    delay = 0;
    return;
  }
  const live = allow(),
    p = localPlayer(s);
  if (!p || p.state === 'extracted' || !graphics.peek()) return;
  if (live) {
    preview(s, p);
    const h = p.deck[p.active],
      gun = weapons[h.weapons[h.weapon]];
    const target = locked.peek() ?? (settings.peek().autoLock && gun.melee ? closestEnemy(s, p) : undefined);
    const enemy = target === undefined ? null : s.enemies.find((e) => e.id === target && !e.hidden);
    if (!enemy) locked.value = undefined;
    else if (!building.peek() && !mapView.peek()) {
      camera.yaw = Math.atan2(enemy.x - p.x, enemy.z - p.z);
      camera.pitch = Math.atan2(enemy.y - p.y - 0.45, Math.sqrt(distance2(enemy, p)));
    }
    if (
      active('fire') &&
      !building.peek() &&
      !mapView.peek() &&
      !decor.peek() &&
      performance.now() > fireAt &&
      h.reload === 0 &&
      (!gun.ammo || h.ammo[h.weapon] > 0)
    ) {
      if (s.phase === 'fortress') practicingUntil.value = s.tick + 114;
      localPulse = true;
      fireAt = performance.now() + (gun.interval * 1000) / 30;
    }
  }
  delay = Math.min(delay + dt, 100);
  while (delay >= 1000 / 30) {
    input(frameInput(live));
    pressed.clear();
    delay -= 1000 / 30;
  }
}
export function consumeView() {
  const firing = localPulse;
  localPulse = false;
  return {
    talkingTo: page.peek() === 'play' ? (pocket.peek()?.talkingTo ?? undefined) : undefined,
    yaw: camera.yaw,
    pitch: camera.pitch,
    overhead: mapView.peek(),
    building: building.peek(),
    ghost,
    selectedTower: selectTower.peek(),
    showCoverage: mapView.peek() && coverage.peek(),
    aiming: aiming(),
    firing,
    decorPreview: decorPoint && { ...decorPoint, valid: !reason.peek() },
  };
}
