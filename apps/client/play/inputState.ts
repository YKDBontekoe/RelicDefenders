import { offeredPrompt } from './prompts';
import { recovering } from '../recovery';
import { signal, computed } from '@preact/signals';
import { clamp, distance2 } from '../../../packages/sim/move';
import {
  canvas,
  chatOpen,
  dialog,
  graphics,
  mapView,
  page,
  party,
  pocket,
  toast,
  wheelOpen,
  type Screen,
} from '../store';
import { settings, padActive, type Binding } from '../settings';
import { resetTouch, touch, touchAim } from './touchControls';
import { touchUI } from './touchViewport';
import { send } from '../net';
import { visit } from './visits';
import { routeView } from './routeView';
import { opening } from './opening';
export const building = signal(false);
export const buildSlot = signal(0);
export const snapGrid = signal(false);
export const selectTower = signal<number | undefined>(undefined);
export const moveTower = signal<number | undefined>(undefined);
/** Pin the quoted tier, so a teammate's upgrade cannot change the purchase under an open dialog. */
export const upgradeId = signal<{ id: number; tier: number } | undefined>(undefined);
/** The boon draft is on screen. The offer itself lives in the private snapshot. */
export const draftOpen = signal(false);
/** Boon ID just picked, held while its card plays out. */
export const draftPick = signal<number | undefined>(undefined);
export const reason = signal('');
export const coverage = signal(true),
  heatmap = signal(false),
  drawing = signal(false);
export const decor = signal<{ kind: number; variant: number; id?: string } | undefined>(undefined);
export const interactPrompt = computed(() => offeredPrompt(pocket.value, building.value || !!decor.value));
export const training = signal(false);
export const practicingUntil = signal(-1);
export const trainingStart = signal({ time: 0, damage: 0 });
export const wheelChoice = signal(0);
export const locked = signal<number | undefined>(undefined);
export const camera = { yaw: 0, pitch: -0.12 };
export const cursor = { x: 0, y: 0 };
export let stroke: { x: number; z: number }[] = [];
export const quick: Record<string, Screen> = {
  inventory: 'inventory',
  skills: 'skills',
  party: 'party',
  help: 'help',
};
export const holds = new Set<Binding>(),
  pressed = new Set<Binding>();
export const device = {
  dragging: false,
  pointerLook: false,
  aimLatch: false,
  sprintLatch: false,
  xAxis: 0,
  zAxis: 0,
};
export const padHeld = new Map<number, Binding>();
export const allow = () =>
  page.peek() === 'play' &&
  !recovering.peek() &&
  !party.peek()?.proposal &&
  !visit.peek() &&
  !opening.peek() &&
  pocket.peek()?.talkingTo == null &&
  !chatOpen.peek() &&
  !dialog.peek() &&
  upgradeId.peek() === undefined &&
  !draftOpen.peek() &&
  !routeView.peek() &&
  !wheelOpen.peek();
export const active = (k: Binding) => holds.has(k) || pressed.has(k) || touch.active(k);
export const aiming = () => touchAim.peek() || (settings.peek().toggleAim ? device.aimLatch : active('aim'));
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
export function reset() {
  resetTouch();
  stroke = [];
  holds.clear();
  pressed.clear();
  padHeld.clear();
  device.xAxis = device.zAxis = 0;
  device.dragging = device.pointerLook = false;
  device.sprintLatch = device.aimLatch = false;
}
export function release() {
  if (document.pointerLockElement) document.exitPointerLock();
  reset();
}
export async function capture() {
  if (touchUI.peek() || padActive.peek() || document.pointerLockElement === canvas || pointerFree()) return;
  try {
    await canvas.requestPointerLock();
  } catch {
    device.pointerLook = true;
    toast('Drag to look or click to capture the pointer.');
  }
}
export function look(x: number, y: number) {
  const opts = settings.peek(),
    factor = aiming() ? opts.aimSensitivity : 1;
  camera.yaw += x * opts.sensitivity * factor;
  camera.pitch = clamp(camera.pitch - y * opts.vertical * (opts.invert ? -1 : 1) * factor, -1.5, 1.5);
  locked.value = undefined;
}
export function pointAtCursor() {
  const r = graphics.peek();
  return mapView.peek() ? r?.aim(cursor.x, cursor.y) : r?.aim();
}
export function startStroke() {
  const p = pointAtCursor();
  if (p) stroke = [{ x: p.x, z: p.z }];
}
export function extendStroke() {
  if (stroke.length && stroke.length < 32) {
    const hit = pointAtCursor();
    if (hit && distance2(stroke.at(-1)!, hit) > 0.6) stroke.push({ x: hit.x, z: hit.z });
  }
}
export function finishStroke() {
  if (stroke.length > 1) send({ type: 'draw', points: stroke });
  stroke = [];
}
export function clearStroke() {
  stroke = [];
}
