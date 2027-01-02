import { signal, effect, computed } from '@preact/signals';
import { aspects, defaultHud, hudFrame } from './play/hudLayout';
export const defaults = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  slide: 'ControlLeft',
  dodge: 'AltLeft',
  fire: 'Mouse0',
  alt: 'Mouse2',
  technique: 'KeyG',
  aim: 'KeyY',
  reload: 'KeyR',
  use: 'KeyF',
  cycleLoot: 'BracketRight',
  shoulder: 'KeyH',
  lock: 'KeyL',
  ping: 'Mouse1',
  build: 'KeyB',
  map: 'Tab',
  one: 'Digit1',
  two: 'Digit2',
  three: 'Digit3',
  four: 'Digit4',
  skill1: 'KeyQ',
  skill2: 'KeyE',
  skill3: 'KeyC',
  skill4: 'KeyV',
  ultimate: 'KeyZ',
  pet: 'KeyX',
  upgrade: 'KeyU',
  target: 'KeyT',
  snap: 'KeyG',
  sell: 'Delete',
  relocate: 'KeyM',
  rotate: 'KeyJ',
  ready: 'Enter',
  hero1: 'F1',
  hero2: 'F2',
  hero3: 'F3',
  hero4: 'F4',
  inventory: 'KeyI',
  skills: 'KeyK',
  wheel: 'KeyO',
  chat: 'Slash',
  pushVoice: 'KeyN',
  party: 'KeyP',
  help: 'Backquote',
  airDash: 'Digit5',
  wallRun: 'ShiftRight',
  glide: 'Digit6',
  grapple: 'Digit7',
  slam: 'Digit8',
  teleport: 'Digit9',
};
export type Binding = keyof typeof defaults;
export const names: Partial<Record<Binding, string>> = {
  use: 'Interact / revive',
  cycleLoot: 'Cycle nearby loot',
  dodge: 'Dodge (double-tap forward)',
  one: 'Weapon / defense 1',
  two: 'Weapon / defense 2',
  three: 'Defense 3',
  four: 'Defense 4',
  fire: 'Fire / place',
  alt: 'Alternate / cancel',
  technique: 'Mastery move',
  snap: 'Snap to grid',
  aim: 'Precision aim',
  lock: 'Lock target',
  map: 'Tactical map',
  build: 'Build mode',
  upgrade: 'Upgrade tower',
  target: 'Target priority',
  sell: 'Sell tower',
  relocate: 'Move tower / ride in Open World',
  pet: 'Pet command',
  shoulder: 'Shoulder swap',
  ready: 'Ready / skip',
  wheel: 'Radial menu',
  pushVoice: 'Push to talk',
  reload: 'Reload / repair',
  help: 'Field guide',
};
/** Mastery moves are off while placing and grid snapping is off while fighting, so one key can serve both. */
const shared = (a: Binding, b: Binding) =>
  (a === 'technique' && b === 'snap') || (a === 'snap' && b === 'technique');
const clashing = (bindings: Record<Binding, string>) =>
  new Set(Object.values(bindings)).size <
  Object.keys(bindings).length - +(bindings.technique === bindings.snap);
export const padDefaults = [
  'jump',
  'dodge',
  'reload',
  'use',
  'skill1',
  'skill2',
  'alt',
  'fire',
  'map',
  'wheel',
  'sprint',
  'aim',
  'build',
  'skill3',
  'skill4',
  'ready',
] as Binding[];
export const defaultSettings = {
  scale: 1,
  lowEffects: false,
  effectQuality: 'auto' as 'auto' | 'low' | 'medium' | 'high',
  friendlyEffects: 100,
  particleDensity: 100,
  cameraShake: 100,
  screenFlash: 100,
  bloom: 100,
  multisample: true,
  steady: false,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  distance: 4.7,
  fov: 66,
  shoulder: 1 as 1 | 0 | -1,
  fixed: false,
  missionOpening: true,
  smoothing: 0.6,
  sensitivity: 0.95,
  vertical: 0.9,
  aimSensitivity: 0.62,
  invert: false,
  autoLock: false,
  toggleSprint: false,
  toggleAim: false,
  ...defaultHud,
  hints: true,
  captions: true,
  showStats: false,
  motionNumbers: true,
  master: 75,
  music: 36,
  effects: 75,
  dialogue: 74,
  voice: 75,
  mute: false,
  push: true,
  layout: 'Auto',
  bindings: { ...defaults },
  pad: padDefaults.slice(),
  deadzone: 0.15,
  rumble: 100,
};
const limits: Record<string, [number, number]> = {
  scale: [0.5, 2],
  distance: [1.8, 9.5],
  fov: [60, 120],
  smoothing: [0, 1],
  sensitivity: [0.05, 3],
  vertical: [0.05, 3],
  aimSensitivity: [0.1, 1.5],
  hud: [0.7, 1.5],
  safeX: [0, 10],
  safeY: [0, 10],
  deadzone: [0.02, 0.4],
};
function validPreference(name: string, value: string | number | boolean) {
  if (name === 'effectQuality' && !['auto', 'low', 'medium', 'high'].some((v) => v === value)) return false;
  if (name === 'hudAspect' && !aspects.some((option) => option === value)) return false;
  if (name === 'layout' && !['Auto', 'Xbox', 'PlayStation'].some((option) => option === value)) return false;
  if (name === 'shoulder' && ![-1, 0, 1].some((option) => option === value)) return false;
  if (typeof value === 'number' && name !== 'shoulder') {
    const [from, to] = limits[name] ?? [0, 100];
    if (!Number.isFinite(value) || value < from || value > to) return false;
  }
  return true;
}
function read(): typeof defaultSettings {
  try {
    const saved = JSON.parse(localStorage.getItem('rd.settings.2') || '{}');
    const config = { ...defaultSettings, bindings: { ...defaults }, pad: padDefaults.slice() };
    for (const [name, initial] of Object.entries(defaultSettings)) {
      if (typeof initial === 'object' || typeof saved?.[name] !== typeof initial) continue;
      const value = saved[name];
      if (!validPreference(name, value)) continue;
      Object.assign(config, { [name]: value });
    }
    for (const key of Object.keys(defaults) as Binding[]) {
      const code = saved?.bindings?.[key];
      if (typeof code === 'string' && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(code) && code !== 'Escape')
        config.bindings[key] = code;
    }
    // Settings saved before mastery moves existed keep every key. The move joins the player's snap key.
    if (!saved?.bindings?.technique) config.bindings.technique = config.bindings.snap;
    if (clashing(config.bindings)) config.bindings = { ...defaults };
    if (
      Array.isArray(saved?.pad) &&
      saved.pad.length === padDefaults.length &&
      new Set(saved.pad).size === padDefaults.length &&
      saved.pad.every((k: unknown) => typeof k === 'string' && Object.hasOwn(defaults, k))
    )
      config.pad = saved.pad;
    return config;
  } catch {
    return defaultSettings;
  }
}
export const settings = signal(read());
export const settingsSaved = signal(false);
const viewport = signal({ width: 0, height: 0 });
export function measureHud() {
  viewport.value = { width: innerWidth, height: innerHeight };
}
export const hudBounds = computed(() =>
  hudFrame(viewport.value.width, viewport.value.height, settings.value),
);
effect(() => {
  const frame = hudBounds.value;
  const style = document.documentElement.style;
  style.setProperty('--hud-width', frame.width + 'px');
  style.setProperty('--hud-height', frame.height + 'px');
  style.setProperty('--hud-top', frame.y + 'px');
});
export function adjust(patch: Partial<typeof defaultSettings>) {
  settings.value = { ...settings.peek(), ...patch };
}
export const listening = signal<Binding | number | undefined>(undefined);
export const gamepad = signal('');
export function pretty(code: string) {
  if (code === 'BracketRight') return ']';
  if (code.startsWith('Arrow')) return code.slice(5);
  return code
    .replace(/^Key|^Digit/, '')
    .replace(/^Mouse0$/, 'LMB')
    .replace(/^Mouse1$/, 'MMB')
    .replace(/^Mouse2$/, 'RMB')
    .replace('Control', 'Ctrl')
    .replace('Left', '')
    .replace('Right', ' R')
    .replace('Backquote', '`')
    .replace('Space', 'Space')
    .replace('Delete', 'Del');
}
export const padActive = signal(false);
export const padDraft = signal<{ index: number; binding: Binding } | undefined>(undefined);
export const placementButtons = [4, 5, 13, 14];
export function bindPad(index: number, binding: Binding) {
  const pad = settings.peek().pad.slice();
  const previous = pad.indexOf(binding);
  if (previous >= 0) pad[previous] = pad[index];
  pad[index] = binding;
  padDraft.value = undefined;
  adjust({ pad });
}
export function padLabels() {
  const { layout } = settings.value;
  const ps =
    layout === 'PlayStation' ||
    (layout === 'Auto' && /dualsense|dualshock|playstation|054c/i.test(gamepad.value));
  return [
    ...(ps
      ? ['Cross', 'Circle', 'Square', 'Triangle', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3']
      : ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS']),
    'D-pad up',
    'D-pad down',
    'D-pad left',
    'D-pad right',
  ];
}
export function padKey(index: number) {
  const icon = ['↑', '↓', '←', '→'][index - 12];
  if (icon) return icon;
  const name = padLabels()[index];
  return ({ Cross: '×', Circle: '○', Square: '□', Triangle: '△' } as Record<string, string>)[name] ?? name;
}
export function key(action: Binding) {
  const current = settings.value;
  let pad = padActive.value ? current.pad.indexOf(action) : -1;
  if (pad < 0 && padActive.value && action === 'technique') pad = current.pad.indexOf('ready');
  return pad >= 0 ? padKey(pad) : pretty(current.bindings[action] || '—');
}
export const cancelKey = () => (padActive.value ? padKey(1) : 'Esc');
export function bind(action: Binding, code: string) {
  const bindings = { ...settings.peek().bindings };
  const prior = bindings[action];
  const partner = (Object.keys(bindings) as Binding[]).find((k) => shared(k, action));
  const taken = (Object.keys(bindings) as Binding[]).some((k) => bindings[k] === code && k !== partner);
  // The displaced action needs a key of its own, so a pair that shares one moves together.
  if (partner && taken && bindings[partner] === prior) bindings[partner] = code;
  for (const k of Object.keys(bindings) as Binding[])
    if (bindings[k] === code && k !== partner) bindings[k] = prior;
  bindings[action] = code;
  adjust({ bindings });
  listening.value = undefined;
}
effect(() => {
  const prefs = settings.value;
  try {
    localStorage.setItem('rd.settings.2', JSON.stringify(prefs));
    settingsSaved.value = true;
  } catch {
    settingsSaved.value = false;
  }
  document.documentElement.classList.toggle('still', prefs.reducedMotion);
  document.documentElement.style.setProperty('--hud', String(prefs.hud));
});
effect(() => {
  document.documentElement.classList.toggle('padActive', padActive.value);
});
