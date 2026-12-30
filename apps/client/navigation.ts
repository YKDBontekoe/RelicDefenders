import { signal } from '@preact/signals';
import { listening } from './settings';
import {
  type Screen,
  page,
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
const historyStack: Screen[] = [];
export function go(next: Screen, reset = false) {
  if (next !== 'play') document.exitPointerLock?.();
  const prev = page.peek();
  const open = dialog.peek();
  if (open && 'notesSince' in open && next !== prev) dialog.value = undefined;
  if (prev === 'inventory' && next !== 'inventory') storageFilter.value = undefined;
  if (reset) historyStack.length = 0;
  else if (next !== prev) historyStack.push(prev);
  listening.value = undefined;
  orbit.yaw = orbit.pitch = 0;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  page.value = next;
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
export function back() {
  if (dialog.peek()) {
    dialog.value = undefined;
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
  go(prior || (snap.peek() ? 'play' : profile.peek()?.heroes.length ? 'camp' : 'login'), trueIfOrphan(prior));
  if (prior) historyStack.pop();
}
function trueIfOrphan(p?: Screen) {
  return !p;
}
export function escapeToPlay() {
  if (snap.peek()) go('play', true);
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
