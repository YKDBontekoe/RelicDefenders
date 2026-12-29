import { isSession } from './validate';
import { signal, batch, computed } from '@preact/signals';
import {
  startChoice,
  type Session,
  type RoomInfo,
  type RunChoice,
  type Visibility,
  type Party,
  type SocialPresence,
  type Receipt,
} from '../../packages/contracts';
import { availableAppearance } from '../../packages/progression/catalog';
import type {
  Action,
  Hero,
  Realm,
  Profile,
  SocialAction,
  Social,
  Inspection,
} from '../../packages/progression';
import type { PrivateState, Snapshot } from '../../packages/sim/types';
import type { Renderer, View, DisplayHero } from './render/api';
import { listening } from './settings';

export type Screen =
  | 'login'
  | 'create'
  | 'camp'
  | 'roster'
  | 'world'
  | 'settings'
  | 'account'
  | 'play'
  | 'pause'
  | 'inventory'
  | 'forge'
  | 'runes'
  | 'skills'
  | 'pets'
  | 'challenges'
  | 'fortress'
  | 'codex'
  | 'party'
  | 'inspect'
  | 'market'
  | 'results'
  | 'history'
  | 'help';
export const page = signal<Screen>('login');
export const user = signal<Session['user'] | undefined>(undefined);
export const profile = signal<Profile | null>(null);
export const realm = signal<Realm>('eternal');
export const selected = signal('');
export const social = signal<Social | null>(null);
export const presence = signal<SocialPresence>({ rooms: [], online: [] });
export const inspected = signal<Inspection | null>(null);
export const inspectTarget = signal('');
export const inventoryItem = signal('');
export const storageFilter = signal(0);
export const codexTarget = signal('');
export const previousRoom = signal<RoomInfo | undefined>(undefined);
export const destination = signal<RunChoice>(startChoice());
export const privacy = signal<Visibility>('private');
export const signed = signal(false);
export const messages = signal<{ id: string; name: string; text: string }[]>([]);
export const party = signal<Party | undefined>(undefined);
export const snap = signal<Snapshot | undefined>(undefined);
export const pocket = signal<PrivateState | undefined>(undefined);
export const receipts = signal<Receipt[]>([]);
export const started = signal<Profile | null>(null);
export const busy = signal('');
export const working = signal(false);
export const status = signal('');
export const liveFPS = signal(0);
export const pingMs = signal(0);
export const canvas = document.getElementById('world') as HTMLCanvasElement;
export const graphics = signal<Renderer | undefined>(undefined);
export const view = signal<View | undefined>(undefined);
export const orbit = { yaw: 0, pitch: 0 };
export const release = signal<
  { providers: string[]; username: boolean; passkey: boolean; ice: string } | undefined
>(undefined);
export const canLinkAccount = computed(() => !!(release.value?.username || release.value?.providers.length));
export const gpu = signal<'checking' | 'ready' | 'lost' | 'unsupported'>('checking');
export const gpuMessage = signal('');
export const id = () => crypto.randomUUID();
export function me() {
  return profile.value!;
}
export const selectedHero = (p = me()): Hero =>
  p.heroes.find((h) => h.id === selected.value) ?? p.heroes.find((h) => h.id === p.deck[0]) ?? p.heroes[0];
export function display(p: Profile, h: Hero): DisplayHero {
  const w = p.items.find((i) => i.id === h.gear[0]);
  return {
    classId: h.classId,
    appearance: availableAppearance(p, h.appearance),
    weapon: w?.weapon,
    element: w?.element,
    skin: w?.skin,
    pet: p.pets.find((a) => a.id === h.pet),
  };
}
export function localPlayer(s = snap.value) {
  return s?.players.find((m) => m.id === profile.value?.id);
}
export const notices = signal<{ id: number; text: string; bad: boolean; action: boolean }[]>([]);
let serial = 0;
export function toast(text: string, bad = false, action = false) {
  if (!text) return;
  const id = ++serial;
  notices.value = [
    ...notices
      .peek()
      .filter((t) => t.text !== text)
      .slice(-2),
    { id, text, bad, action },
  ];
  window.setTimeout(() => (notices.value = notices.peek().filter((n) => n.id !== id)), action ? 1800 : 4000);
}
export const fail = (e: unknown) => toast(e instanceof Error ? e.message : String(e), true);
export const dialog = signal<
  { title: string; message: string; label: string; confirm: () => void } | undefined
>(undefined);
export function ask(title: string, message: string, label: string, confirm: () => void) {
  document.exitPointerLock?.();
  dialog.value = { title, message, label, confirm };
}
const historyStack: Screen[] = [];
export function go(next: Screen, reset = false) {
  if (next !== 'play') document.exitPointerLock?.();
  const prev = page.peek();
  if (prev === 'inventory' && next !== 'inventory') storageFilter.value = 0;
  if (reset) historyStack.length = 0;
  else if (next !== prev) historyStack.push(prev);
  listening.value = undefined;
  orbit.yaw = orbit.pitch = 0;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  page.value = next;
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
export async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    '/api/' + path,
    body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(data?.message || 'Unable to reach the game service.');
  return data as T;
}
export async function run<T>(label: string, fn: () => Promise<T>) {
  if (busy.peek()) return;
  try {
    busy.value = label;
    return await fn();
  } catch (e) {
    fail(e);
  } finally {
    busy.value = '';
  }
}
export function apply(p: Profile) {
  const prior = profile.peek();
  if (
    p.realm === realm.peek() &&
    (!prior || prior.id !== p.id || prior.realm !== p.realm || prior.revision <= p.revision)
  )
    profile.value = p;
}
export async function act(action: Action, msg?: string): Promise<Profile | undefined> {
  if (working.peek()) return;
  working.value = true;
  try {
    const args = { action, realm: realm.peek(), request: id() };
    const p = await request<Profile>('act', args).catch((e) => {
      if (e instanceof TypeError) return request<Profile>('act', args);
      throw e;
    });
    apply(p);
    if (msg) toast(msg);
    return p;
  } catch (e) {
    fail(e);
  } finally {
    working.value = false;
  }
}
export async function interact(action: SocialAction, msg?: string) {
  if (working.peek()) return;
  working.value = true;
  try {
    const r = await request<{ social: Social; profile: Profile }>('social', {
      action,
      realm: realm.peek(),
      request: id(),
    });
    batch(() => {
      social.value = r.social;
      apply(r.profile);
    });
    if (msg) toast(msg);
    return r;
  } catch (e) {
    fail(e);
  } finally {
    working.value = false;
  }
}
export async function inspect(player: string) {
  await run('Opening armory', async () => {
    inspected.value = await request<Inspection>('inspect', { realm: realm.peek(), player });
    go('inspect');
  });
}
export async function refresh() {
  const r = realm.peek();
  const { profile: p, active } = await request<{ profile: Profile; active?: RoomInfo }>('session', {
    realm: r,
  });
  if (realm.peek() === r) {
    apply(p);
    previousRoom.value = active?.realm === r ? active : undefined;
  }
  return p;
}
export async function updateSocial() {
  const viewer = profile.peek(),
    r = realm.peek(),
    before = social.peek();
  if (!viewer || viewer.realm !== r) return;
  const {
    social: s,
    profile: newer,
    ...present
  } = await request<SocialPresence & { social: Social; profile?: Profile }>('status', {
    realm: r,
    revision: viewer.revision,
  });
  if (profile.peek()?.realm !== r || profile.peek()?.id !== viewer.id || realm.peek() !== r) return;
  if (newer?.id === viewer.id) apply(newer);
  // A newer local action already supplied its own social snapshot.
  if (before !== social.peek()) return;
  const last = s.messages.at(-1);
  if (before && last && before.messages.at(-1)?.time !== last.time && last.from.id !== viewer.id)
    toast('Message from ' + last.from.name);
  batch(() => {
    social.value = s;
    presence.value = present;
  });
}
export async function updateSession() {
  const result = await request<unknown>('auth/get-session');
  if (!isSession(result)) throw Error('Invalid account response.');
  user.value = result?.user;
  return result?.user;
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
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    window.prompt('Copy this link', text);
  }
}
export const mapView = signal(false);
export const chatOpen = signal(false);
export const wheelOpen = signal(false);
export const captured = signal(false);
export const connected = signal(false);
