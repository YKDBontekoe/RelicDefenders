import { signal } from '@preact/signals';
import type { RunChoice } from '../../packages/contracts';
import { campaignAccess, nextCampaign } from '../../packages/progression';
import { listening, settings } from './settings';
import { passScreen, type Passage } from './transitions';
import {
  type Screen,
  page,
  me,
  profile,
  inventoryItem,
  storageFilter,
  destination,
  party,
  snap,
  orbit,
  coreFocus,
  toast,
} from './state';
export const dialog = signal<
  | { title: string; message: string; label: string; confirm: () => void }
  | { notesSince: number | undefined }
  | undefined
>(undefined);
export function ask(title: string, message: string, label: string, confirm: () => void) {
  document.exitPointerLock?.();
  dialog.value = { title, message, label, confirm };
}
/** The player's last step between screens. Every step is a new object, so repeats still count. */
export const moved = signal<{ cue: 'open' | 'back' } | undefined>(undefined);
const historyStack: Screen[] = [];
let missionPlan: RunChoice | undefined;
type SettingsCategory = 'graphics' | 'camera' | 'interface' | 'audio' | 'keyboard' | 'controller';
export const settingsCategory = signal<SettingsCategory>('graphics');
export function openSettings(category: SettingsCategory) {
  settingsCategory.value = category;
  go('settings');
}
/** The hero's build screens sit side by side. */
const builds: Screen[] = ['inventory', 'skills', 'pets', 'runes', 'forge'];
function passage(prev: Screen, next: Screen, returning: boolean): Passage {
  if (snap.peek() || (builds.includes(prev) && builds.includes(next))) return 'level';
  return returning || next === 'login' || (next === 'camp' && prev !== 'login') ? 'back' : 'deeper';
}
/** Arriving on a battlefield has its own presentation, so only a return to the same run fades. */
type Move = 'forward' | 'return' | 'arrive';
/** A reset without a return is the game's own doing, so it stays silent. */
function sound(move: Move, reset: boolean) {
  if (move === 'return') moved.value = { cue: 'back' };
  else if (!reset) moved.value = { cue: 'open' };
}
export function go(next: Screen, reset = false, move: Move = 'forward') {
  if (next !== 'play') document.exitPointerLock?.();
  const prev = page.peek();
  // The sticks must answer a thumb the moment the battle returns, so touch skips that fade too.
  const atOnce =
    next === 'play' &&
    (move === 'arrive' || !snap.peek() || document.documentElement.dataset.touchUi !== undefined);
  if (next !== prev && !atOnce && !settings.peek().reducedMotion)
    passScreen(passage(prev, next, move === 'return'));
  const open = dialog.peek();
  if (open && 'notesSince' in open && next !== prev) dialog.value = undefined;
  if (prev === 'inventory' && next !== 'inventory') storageFilter.value = undefined;
  if (prev === 'settings' && next !== 'settings') settingsCategory.value = 'graphics';
  if (next === 'camp' || next === 'world') missionPlan = undefined;
  if (reset) historyStack.length = 0;
  else if (next !== prev) historyStack.push(prev);
  listening.value = undefined;
  orbit.yaw = orbit.pitch = 0;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  page.value = next;
  if (next !== prev) sound(move, reset);
}
export function openInventory(item?: string) {
  if (item) {
    inventoryItem.value = item;
    storageFilter.value = 0;
  }
  go('inventory');
}
/** Open the cores screen on one defense. */
export function openCores(defense?: number) {
  coreFocus.value = defense;
  go('cores');
}
export function openMap(map: number, mode = 0) {
  destination.value = { ...destination.peek(), mode, map, modifiers: [] };
  go('world');
}
/** Keep a camp preview separate from the room's authoritative destination. */
export function planMission(choice: RunChoice) {
  missionPlan = choice;
}
/** Resume a preview once, otherwise start on the party's next available chapter. */
export function openCampaign() {
  if (missionPlan) {
    destination.value = missionPlan;
    go('world');
  } else openMap(nextCampaign(party.peek()?.campaign ?? campaignAccess(me())));
}
export function back() {
  if (dialog.peek()) {
    dialog.value = undefined;
    moved.value = { cue: 'back' };
    return;
  }
  if (listening.peek() != null) {
    listening.value = undefined;
    return;
  }
  if (page.peek() === 'login') return;
  if (page.peek() === 'camp') {
    go('settings');
    return;
  }
  if (page.peek() === 'play') {
    go('pause');
    return;
  }
  if (page.peek() === 'results') return;
  if (page.peek() === 'create' && !profile.peek()?.heroes.length) {
    go('account');
    return;
  }
  const prior = historyStack.pop();
  go(
    prior || (snap.peek() ? 'play' : profile.peek()?.heroes.length ? 'camp' : 'login'),
    trueIfOrphan(prior),
    'return',
  );
  if (prior) historyStack.pop();
}
function trueIfOrphan(p?: Screen) {
  return !p;
}
export function escapeToPlay() {
  if (snap.peek()) go('play', true, 'return');
}
export const invite = () => new URLSearchParams(location.search);
export function invitation() {
  const q = invite();
  return { room: q.get('party') || undefined, invite: q.get('invite') || undefined };
}
export function link() {
  const p = party.peek();
  if (!p) return '';
  const url = new URL('/', location.origin);
  url.searchParams.set('party', p.id);
  url.searchParams.set('invite', p.invite);
  url.searchParams.set('realm', p.realm);
  return url.href;
}
export async function copy(text: string, label = 'Copy this link') {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    window.prompt(label, text);
  }
}
