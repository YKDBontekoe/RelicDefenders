import { signal, effect } from '@preact/signals';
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
  aim: 'KeyY',
  reload: 'KeyR',
  use: 'KeyF',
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
  dodge: 'Dodge (also double W)',
  one: 'Weapon / defense 1',
  two: 'Weapon / defense 2',
  three: 'Defense 3',
  four: 'Defense 4',
  fire: 'Fire / place',
  alt: 'Alternate / cancel',
  aim: 'Precision aim',
  lock: 'Melee lock',
  map: 'Tactical map',
  build: 'Build mode',
  upgrade: 'Upgrade tower',
  target: 'Target priority',
  sell: 'Sell tower',
  relocate: 'Move tower',
  pet: 'Pet command',
  shoulder: 'Shoulder swap',
  ready: 'Ready / skip',
  wheel: 'Radial menu',
  pushVoice: 'Push to talk',
  reload: 'Reload / repair',
  help: 'Field guide',
};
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
  steady: false,
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  distance: 4.7,
  fov: 66,
  shoulder: 1 as 1 | 0 | -1,
  fixed: false,
  smoothing: 0.6,
  sensitivity: 0.95,
  vertical: 0.9,
  invert: false,
  autoLock: false,
  toggleSprint: false,
  toggleAim: false,
  hud: 1,
  minimapLeft: false,
  safeWidth: 1840,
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
};
function read() {
  try {
    return JSON.parse(localStorage.getItem('rd.settings.2') || '{}');
  } catch {
    return {};
  }
}
export const settings = signal({
  ...defaultSettings,
  ...read(),
  bindings: { ...defaults, ...read().bindings },
} as typeof defaultSettings);
export function adjust(patch: Partial<typeof defaultSettings>) {
  settings.value = { ...settings.peek(), ...patch };
}
export const listening = signal<Binding | number | undefined>(undefined);
export const gamepad = signal('');
export function pretty(code: string) {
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
export const key = (action: Binding) => pretty(settings.value.bindings[action] || '—');
export function bind(action: Binding, code: string) {
  const bindings = { ...settings.peek().bindings };
  const prior = bindings[action];
  for (const k of Object.keys(bindings) as Binding[]) if (bindings[k] === code) bindings[k] = prior;
  bindings[action] = code;
  adjust({ bindings });
  listening.value = undefined;
}
effect(() => {
  const prefs = settings.value;
  localStorage.setItem('rd.settings.2', JSON.stringify(prefs));
  document.documentElement.classList.toggle('still', prefs.reducedMotion);
  document.documentElement.style.setProperty('--hud', String(prefs.hud));
});
