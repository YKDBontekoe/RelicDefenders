import type { Binding } from '../settings';

export const heroKeys: Binding[] = ['hero1', 'hero2', 'hero3', 'hero4'];
export const castKeys: Binding[] = ['skill1', 'skill2', 'skill3', 'skill4', 'ultimate', 'pet'];
export const slotKeys: Binding[] = ['one', 'two', 'three', 'four'];

// A single cancel closes just the foremost layer, leaving its parent intact.
const layers = [
  'navigation',
  'chat',
  'visit',
  'conversation',
  'branch',
  'draft',
  'route',
  'wheel',
  'training',
  'move',
  'decor',
  'drawing',
  'building',
  'map',
] as const;
type Layer = (typeof layers)[number];
export function cancelTarget(visible: Record<Layer, boolean>) {
  return layers.find((layer) => visible[layer]) ?? 'navigation';
}

type Context = { key: Binding; building: boolean; placing: boolean; map: boolean; fortress: boolean };
const bindings = {
  inventory: 'quick',
  cycleLoot: 'cycleLoot',
  skills: 'quick',
  party: 'quick',
  help: 'quick',
  map: 'map',
  wheel: 'wheel',
  chat: 'chat',
  build: 'build',
  ready: 'ready',
  ping: 'ping',
  shoulder: 'shoulder',
  aim: 'aim',
  sprint: 'sprint',
  lock: 'lock',
  forward: 'forward',
} as const satisfies Partial<Record<Binding, string>>;

type Command =
  | (typeof bindings)[keyof typeof bindings]
  | 'use'
  | 'cancel'
  | 'place'
  | 'hero'
  | 'slot'
  | 'cast'
  | 'snap'
  | 'technique'
  | 'rotate'
  | 'operation';
const direct: Partial<Record<Binding, Command>> = bindings;
const rules: [Command, (context: Context) => boolean][] = [
  ['use', (c) => c.key === 'use' && c.fortress && !c.placing && !c.map],
  ['cancel', (c) => c.key === 'alt' && (c.placing || c.map)],
  ['place', (c) => c.key === 'fire' && c.placing],
  ['ping', (c) => c.key === 'fire' && c.map],
  ['hero', (c) => heroKeys.includes(c.key)],
  ['slot', (c) => slotKeys.includes(c.key)],
  ['cast', (c) => !c.map && castKeys.includes(c.key)],
  ['snap', (c) => c.placing && c.key === 'snap'],
  ['technique', (c) => !c.placing && !c.map && c.key === 'technique'],
  ['rotate', (c) => c.placing && c.key === 'rotate'],
  ['operation', (c) => c.building && ['upgrade', 'target', 'sell', 'reload', 'relocate'].includes(c.key)],
];
export function commandFor(key: Binding, building: boolean, decor: boolean, map: boolean, fortress: boolean) {
  if (direct[key]) return direct[key];
  const context = { key, building, placing: building || decor, map, fortress };
  return rules.find(([, matches]) => matches(context))?.[0];
}
