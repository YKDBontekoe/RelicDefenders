import { signal, computed } from '@preact/signals';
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
import { resolvedElement } from '../../packages/progression/loot';
import { availableAppearance, gearFinish } from '../../packages/progression/catalog';
import {
  type Hero,
  type Realm,
  type Profile,
  type Social,
  type Inspection,
} from '../../packages/progression';
import { type HeroBuild, type PrivateState, type Snapshot } from '../../packages/sim/types';
import type { Settled } from './play/menuSound';
import { type Renderer, type View, type DisplayHero } from './render/core/api';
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
  | 'rankings'
  | 'cores'
  | 'playtime'
  | 'prestige'
  | 'fortress'
  | 'codex'
  | 'party'
  | 'inspect'
  | 'market'
  | 'cursed'
  | 'results'
  | 'history'
  | 'help';
export const page = signal<Screen>('login');
export const user = signal<Session['user'] | undefined>(undefined);
export const profile = signal<Profile | null>(null);
export const realm = signal<Realm>('eternal');
export const selected = signal('');
export const editId = signal('');
export const social = signal<Social | null>(null);
export const presence = signal<SocialPresence>({ rooms: [], online: [] });
export const inspected = signal<Inspection | null>(null);
export const inspectTarget = signal('');
export const inventoryItem = signal('');
// Explicit shortcuts, including "All equipment" (0), temporarily override saved filters.
export const storageFilter = signal<number | undefined>(undefined);
export const codexTarget = signal('');
/** Defense to open on the next visit to the cores screen. */
export const coreFocus = signal<number | undefined>(undefined);
/** Board to open on the next visit to Daily rankings. */
export const rankingBoard = signal<{ day?: number; difficulty: number; party: number } | undefined>(
  undefined,
);
export const previousRoom = signal<RoomInfo | undefined>(undefined);
export const destination = signal<RunChoice>(startChoice());
export const privacy = signal<Visibility>('private');
export const partyName = signal('');
export const statusMs = signal(0);
export const signed = signal(false);
export const messages = signal<{ id: string; name: string; text: string }[]>([]);
export const party = signal<(Party & { receivedAt?: number }) | undefined>(undefined);
export const snap = signal<Snapshot | undefined>(undefined);
export const pocket = signal<PrivateState | undefined>(undefined);
export const receipts = signal<Receipt[]>([]);
export const started = signal<Profile | null>(null);
// Keep the last settled profile so later inventory actions cannot change earned totals.
export const finished = signal<Profile | null>(null);
export const busy = signal('');
export const working = signal(false);
/** The last change the server accepted. Menus sound it. */
export const settled = signal<Settled | undefined>(undefined);
export const status = signal('');
export const liveFPS = signal(0);
export const pingMs = signal(0);
export const canvas = document.getElementById('world') as HTMLCanvasElement;
export const graphics = signal<Renderer | undefined>(undefined);
export const view = signal<View | undefined>(undefined);
export const orbit = { yaw: 0, pitch: 0 };
export const release = signal<
  { providers: string[]; username: boolean; passkey: boolean; ice: string; openWorld?: boolean } | undefined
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
export function displayBuild(h: HeroBuild): DisplayHero {
  const w = h.weapons[0];
  return {
    classId: h.classId,
    appearance: h.appearance,
    prestige: h.prestige,
    weapon: w?.id,
    element: w?.element,
    skin: w?.skin,
    finish: w?.finish,
    pet: h.pet
      ? { kind: h.pet.id, stage: h.pet.stage, rare: h.pet.rare, accessory: h.pet.accessory, form: h.pet.form }
      : undefined,
  };
}
export function display(p: Profile, h: Hero): DisplayHero {
  const w = p.items.find((i) => i.id === h.gear[0]);
  return {
    classId: h.classId,
    appearance: availableAppearance(p, h.appearance),
    prestige: h.prestige,
    weapon: w?.weapon,
    element: w ? resolvedElement(p, w) || undefined : undefined,
    skin: w?.skin,
    finish: gearFinish(w?.tier),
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
export const mapView = signal(false);
export const chatOpen = signal(false);
export const wheelOpen = signal(false);
export const captured = signal(false);
export const connected = signal(false);
