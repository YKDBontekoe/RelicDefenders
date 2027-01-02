import { BossId } from '../../../packages/content/ids';
import { clamp } from '../../../packages/sim/move';
import { type Point, type Layout, beneath, floorAt, waterAt } from '../../../packages/content/layout';
import type { Player, Effect } from '../../../packages/sim/types';
import { transition } from './soundtrack';
import { openAir, RecordedBank, recordedGain } from './recordedBank';
import { WeaponAudio } from './weaponAudio';
import type { MenuCue } from './menuSound';
import { menuShapes } from './menuShapes';

export type Cue =
  | MenuCue
  | 'seal'
  | 'crack'
  | 'reveal'
  | 'click'
  | 'bell'
  | 'passage'
  | 'step'
  | 'footpad'
  | 'hammer'
  | 'basket'
  | 'foliage'
  | 'lantern'
  | 'quench'
  | 'page'
  | 'paddle'
  | 'windlass'
  | 'clasp'
  | 'landslide'
  | 'fissure'
  | 'creak'
  | 'sluice'
  | 'ripple'
  | 'wing'
  | 'applause'
  | 'water'
  | 'plank'
  | 'metal'
  | 'build'
  | 'rifle'
  | 'heavy'
  | 'blade'
  | 'bow'
  | 'launch'
  | 'magic'
  | 'warning'
  | 'shatter'
  | 'hit'
  | 'burst'
  | 'treasure'
  | 'wind'
  | 'leap'
  | 'flip'
  | 'land'
  | 'slide'
  | 'dash'
  | 'restore'
  | 'signal'
  | 'telegraph';
export type Part = [
  source: 'noise' | 'sine' | 'triangle',
  first: number,
  last: number,
  seconds: number,
  volume: number,
  delay?: number,
  hold?: number,
];
// Generated stand-ins for recordings that have not arrived. Noise, material
// resonances and pitch sweeps shape each short, aperiodic envelope.
const shapes: Record<Cue, Part[]> = {
  ...menuShapes,
  seal: [
    ['noise', 129, 1173, 0.88, 0.114, 0, 0.49],
    ['sine', 82, 249, 1.28, 0.116, 0.041, 0.65],
    ['triangle', 481, 126, 0.86, 0.036, 0.189],
  ],
  crack: [
    ['noise', 3786, 481, 0.239, 0.21],
    ['noise', 6591, 1487, 0.258, 0.089, 0.147],
    ['sine', 1492, 411, 0.414, 0.059, 0.027],
    ['sine', 57, 31, 0.492, 0.142],
  ],
  reveal: [
    ['noise', 973, 4708, 0.486, 0.064],
    ['sine', 231, 82, 0.742, 0.106],
    ['sine', 1282, 1280, 1.67, 0.081, 0.017, 0.24],
    ['sine', 2384, 2314, 1.06, 0.044, 0.086, 0.16],
  ],
  bell: [
    ['noise', 5210, 410, 0.054, 0.074],
    ['sine', 198, 197, 3.11, 0.062, 0.023, 0.74],
    ['sine', 402, 401, 2.74, 0.061, 0, 0.56],
    ['sine', 404.6, 403.6, 2.1, 0.025, 0.019, 0.46],
    ['sine', 476, 474, 2.11, 0.044, 0.012, 0.44],
    ['sine', 611, 609, 1.82, 0.032, 0.009, 0.24],
    ['sine', 829, 827, 1.28, 0.036, 0, 0.215],
    ['sine', 1319, 1316, 0.875, 0.029, 0.004, 0.116],
    ['sine', 1742, 1741, 0.47, 0.019],
  ],
  passage: [
    ['noise', 198, 2883, 0.55, 0.08, 0, 0.19],
    ['noise', 3197, 217, 0.483, 0.034, 0.244, 0.134],
    ['sine', 552, 1285, 0.65, 0.016, 0.053, 0.21],
    ['sine', 1568, 2177, 0.493, 0.007, 0.173, 0.11],
  ],
  click: [
    ['noise', 2800, 980, 0.043, 0.095],
    ['sine', 1250, 625, 0.062, 0.047],
  ],
  step: [
    ['noise', 670, 135, 0.135, 0.29],
    ['sine', 126, 64, 0.082, 0.14],
    ['noise', 3200, 840, 0.087, 0.07, 0.036],
  ],
  footpad: [
    ['noise', 790, 190, 0.153, 0.12],
    ['noise', 3200, 1470, 0.077, 0.057, 0.031],
    ['sine', 148, 68, 0.075, 0.067],
  ],
  hammer: [
    ['noise', 4600, 1032, 0.062, 0.228],
    ['triangle', 315, 287, 0.09, 0.115],
    ['sine', 1910, 1880, 0.467, 0.043],
    ['sine', 3391, 3377, 0.291, 0.037],
    ['noise', 915, 571, 0.139, 0.078, 0.051],
  ],
  // Market work. Short scuffs, hollow knocks and damped fittings leave room for voices.
  basket: [
    ['noise', 1107, 404, 0.219, 0.112, 0, 0.088],
    ['sine', 161, 98, 0.129, 0.075, 0.123],
    ['noise', 674, 262, 0.129, 0.134, 0.122],
    ['noise', 782, 187, 0.071, 0.068, 0.207],
  ],
  foliage: [
    ['noise', 2873, 1195, 0.257, 0.052, 0, 0.11],
    ['noise', 1769, 3574, 0.192, 0.044, 0.082, 0.073],
    ['noise', 2349, 672, 0.36, 0.068, 0.193, 0.176],
    ['sine', 452, 399, 0.088, 0.026, 0.349],
  ],
  lantern: [
    ['noise', 2915, 848, 0.08, 0.113],
    ['sine', 2411, 2376, 0.152, 0.032],
    ['sine', 3218, 3206, 0.106, 0.023, 0.004],
    ['noise', 1624, 584, 0.1, 0.063, 0.087],
    ['sine', 2353, 2317, 0.113, 0.016, 0.092],
  ],
  quench: [
    ['noise', 1267, 543, 0.154, 0.093],
    ['noise', 6139, 1661, 0.78, 0.079, 0.033, 0.363],
    ['noise', 2517, 685, 0.654, 0.085, 0.108, 0.189],
    ['noise', 7824, 2345, 0.318, 0.042, 0.212, 0.096],
  ],
  page: [
    ['noise', 1269, 3221, 0.221, 0.093, 0, 0.144],
    ['noise', 4396, 872, 0.238, 0.071, 0.147, 0.071],
    ['noise', 834, 231, 0.099, 0.103, 0.277],
    ['noise', 2420, 728, 0.173, 0.039, 0.302],
  ],
  paddle: [
    ['noise', 718, 198, 0.139, 0.136],
    ['sine', 123, 81, 0.161, 0.067],
    ['noise', 1842, 396, 0.71, 0.126, 0.037, 0.318],
    ['noise', 3814, 672, 0.418, 0.072, 0.162, 0.139],
    ['noise', 2716, 872, 0.227, 0.042, 0.37, 0.068],
  ],
  windlass: [
    ['noise', 810, 137, 0.531, 0.26, 0, 0.248],
    ['triangle', 96, 56, 0.46, 0.047, 0, 0.21],
    ['noise', 3400, 620, 0.172, 0.155, 0.037],
    ['sine', 1373, 1063, 0.206, 0.05, 0.082],
    ['noise', 610, 190, 0.513, 0.235, 0.21, 0.22],
    ['noise', 3900, 440, 0.153, 0.127, 0.319],
    ['triangle', 124, 81, 0.331, 0.065, 0.361],
    ['noise', 830, 230, 0.459, 0.208, 0.451, 0.27],
    ['sine', 1087, 983, 0.178, 0.042, 0.536],
    ['noise', 3410, 910, 0.117, 0.126, 0.551],
    ['noise', 2864, 491, 0.115, 0.132, 0.132],
    ['noise', 3863, 934, 0.129, 0.147, 0.23],
    ['noise', 4803, 620, 0.107, 0.102, 0.42],
    ['noise', 2272, 546, 0.147, 0.164, 0.657],
    ['noise', 820, 356, 0.141, 0.193, 0.795],
  ],
  clasp: [
    ['noise', 1860, 83, 0.26, 0.46],
    ['sine', 128, 48, 0.392, 0.213],
    ['noise', 5300, 770, 0.13, 0.206, 0.052],
    ['sine', 1328, 1181, 0.326, 0.051, 0.058],
    ['sine', 651, 625, 0.36, 0.046, 0.078],
  ],
  landslide: [
    ['noise', 546, 81, 0.84, 0.541, 0, 0.53],
    ['sine', 95, 29, 0.579, 0.178],
    ['noise', 1553, 264, 0.311, 0.259, 0.063],
    ['noise', 378, 126, 0.722, 0.516, 0.193, 0.42],
    ['noise', 2506, 181, 0.193, 0.139, 0.408],
  ],
  fissure: [
    ['noise', 8640, 2610, 0.091, 0.138],
    ['triangle', 1831, 365, 0.119, 0.081, 0.048],
    ['noise', 1478, 98, 0.728, 0.311, 0.097, 0.282],
    ['sine', 2254, 2101, 0.273, 0.032, 0.131, 0.077],
    ['noise', 4610, 1786, 0.115, 0.132, 0.224],
    ['noise', 7722, 489, 0.413, 0.128, 0.335, 0.141],
    ['sine', 168, 41, 0.389, 0.121, 0.36],
  ],
  creak: [
    ['noise', 910, 336, 0.459, 0.204, 0, 0.262],
    ['triangle', 154, 198, 0.255, 0.051, 0.079, 0.142],
    ['noise', 4472, 618, 0.206, 0.124, 0.14],
    ['triangle', 312, 107, 0.218, 0.055, 0.183],
    ['noise', 1668, 156, 0.454, 0.218, 0.311, 0.141],
    ['sine', 137, 72, 0.329, 0.172, 0.406],
  ],
  sluice: [
    ['noise', 445, 1785, 0.561, 0.239, 0, 0.23],
    ['noise', 2681, 460, 0.691, 0.254, 0.106, 0.427],
    ['noise', 1084, 261, 0.659, 0.273, 0.32, 0.422],
    ['sine', 389, 930, 0.069, 0.044, 0.471],
    ['sine', 315, 821, 0.106, 0.031, 0.534],
  ],
  ripple: [
    ['noise', 3250, 1008, 0.326, 0.039],
    ['noise', 1814, 461, 0.547, 0.075, 0.122],
    ['sine', 572, 1026, 0.057, 0.021, 0.238],
    ['sine', 403, 884, 0.086, 0.026, 0.361],
    ['noise', 1804, 693, 0.297, 0.051, 0.408],
  ],
  wing: [
    ['noise', 2100, 184, 0.187, 0.105],
    ['noise', 2282, 570, 0.143, 0.11, 0.147],
    ['noise', 2133, 196, 0.179, 0.079, 0.29],
  ],
  applause: [
    ['noise', 3103, 1906, 0.053, 0.14],
    ['noise', 1596, 726, 0.125, 0.139, 0.009],
    ['noise', 4132, 2224, 0.041, 0.056, 0.015],
  ],
  water: [
    ['noise', 2200, 240, 0.29, 0.26],
    ['sine', 282, 764, 0.046, 0.048, 0.063],
  ],
  plank: [
    ['sine', 163, 90, 0.16, 0.185],
    ['noise', 1300, 360, 0.16, 0.18],
    ['triangle', 321, 255, 0.13, 0.06, 0.02],
  ],
  metal: [
    ['noise', 4600, 1400, 0.087, 0.105],
    ['sine', 904, 761, 0.13, 0.083],
    ['sine', 186, 69, 0.15, 0.15],
  ],
  build: [
    ['noise', 1527, 100, 0.32, 0.5],
    ['sine', 220, 51, 0.24, 0.31],
    ['triangle', 1190, 994, 0.24, 0.089, 0.092],
    ['noise', 3800, 1720, 0.18, 0.11, 0.14],
  ],
  rifle: [
    ['noise', 7930, 310, 0.135, 0.57],
    ['sine', 193, 51, 0.11, 0.41],
    ['triangle', 105, 46, 0.18, 0.16],
    ['noise', 2130, 630, 0.09, 0.13, 0.067],
  ],
  heavy: [
    ['noise', 7720, 420, 0.29, 0.64],
    ['sine', 243, 44, 0.32, 0.44],
    ['noise', 940, 146, 0.37, 0.38, 0.068],
  ],
  blade: [
    ['noise', 530, 3700, 0.19, 0.25],
    ['triangle', 112, 55, 0.23, 0.17],
    ['sine', 1790, 763, 0.15, 0.112, 0.12],
  ],
  bow: [
    ['noise', 2700, 1100, 0.15, 0.21],
    ['triangle', 427, 96, 0.17, 0.13],
    ['noise', 1540, 740, 0.085, 0.19, 0.12],
  ],
  launch: [
    ['noise', 3600, 650, 0.54, 0.42],
    ['triangle', 236, 70, 0.29, 0.33],
    ['sine', 155, 470, 0.43, 0.075, 0.09],
  ],
  magic: [
    ['sine', 1460, 226, 0.25, 0.19],
    ['noise', 630, 5960, 0.23, 0.25],
    ['sine', 2110, 480, 0.35, 0.066, 0.032],
  ],
  warning: [
    ['noise', 1600, 151, 0.38, 0.48],
    ['triangle', 367, 141, 0.73, 0.28],
    ['sine', 630, 223, 0.61, 0.16, 0.081],
  ],
  shatter: [
    ['noise', 5120, 1920, 0.22, 0.21],
    ['sine', 2760, 1510, 0.28, 0.1],
    ['sine', 3500, 2634, 0.29, 0.051, 0.035],
  ],
  hit: [
    ['noise', 1800, 390, 0.09, 0.19],
    ['triangle', 184, 98, 0.1, 0.18],
  ],
  burst: [
    ['sine', 101, 28, 0.76, 0.44],
    ['noise', 3140, 61, 0.64, 0.59],
    ['noise', 545, 104, 0.81, 0.38, 0.04],
  ],
  treasure: [
    ['triangle', 1170, 1810, 0.23, 0.082],
    ['sine', 2920, 3050, 0.34, 0.078, 0.026],
    ['noise', 6210, 1350, 0.23, 0.057],
  ],
  wind: [['noise', 2630, 373, 0.31, 0.22]],
  // A push off the ground, then cloth moving through the air.
  leap: [
    ['noise', 760, 190, 0.09, 0.26],
    ['sine', 118, 204, 0.11, 0.12],
    ['noise', 640, 2380, 0.21, 0.13, 0.024],
  ],
  flip: [
    ['noise', 520, 3150, 0.16, 0.19],
    ['noise', 2900, 610, 0.2, 0.15, 0.115],
    ['sine', 236, 388, 0.13, 0.045],
  ],
  land: [
    ['sine', 112, 41, 0.17, 0.36],
    ['noise', 940, 118, 0.15, 0.34],
    ['noise', 2700, 620, 0.12, 0.09, 0.028],
  ],
  slide: [
    ['noise', 1480, 520, 0.42, 0.24, 0, 0.21],
    ['noise', 3900, 1700, 0.34, 0.075, 0.012, 0.16],
  ],
  dash: [
    ['noise', 480, 3600, 0.1, 0.24],
    ['noise', 3300, 380, 0.24, 0.23, 0.07],
    ['sine', 152, 74, 0.15, 0.13],
  ],
  restore: [
    ['triangle', 346, 1075, 0.64, 0.15],
    ['sine', 1703, 2187, 0.72, 0.066],
    ['noise', 600, 4500, 0.47, 0.12],
  ],
  signal: [
    ['sine', 1670, 918, 0.16, 0.105],
    ['noise', 1540, 872, 0.1, 0.094],
  ],
  telegraph: [
    ['triangle', 102, 463, 0.45, 0.26],
    ['noise', 620, 1370, 0.33, 0.23],
    ['sine', 612, 1290, 0.34, 0.119],
  ],
};
export function spatial(listener: Player, at?: Point) {
  if (!at) return { volume: 1, pan: 0 };
  const x = at.x - listener.x,
    z = at.z - listener.z;
  const d = Math.hypot(x, at.y - listener.y, z);
  const right = x * Math.cos(listener.yaw) - z * Math.sin(listener.yaw);
  return {
    volume: clamp((1 / (1 + (d / 7) ** 2)) * clamp((43 - d) / 9, 0, 1), 0, 1),
    pan: clamp(right / Math.max(3, d), -0.94, 0.94),
  };
}
export function footfall(p: Player, area: Layout): Cue {
  if (area.land) {
    for (const s of area.spatial?.at(p.x, p.z) ?? area.solids)
      if (s.timber && beneath(s, p.x, p.z) && Math.abs(p.y - floorAt(s, p.x, p.z)) < 0.107) return 'plank';
    const water = waterAt(area, p.x, p.z);
    return water && p.y <= water.y + 0.03 ? 'water' : 'step';
  }
  const contains = (s: { x: number; z: number; w: number; d: number }) =>
    Math.abs(p.x - s.x) <= s.w / 2 && Math.abs(p.z - s.z) <= s.d / 2;
  const ground = area.solids.find((s) => contains(s) && p.y >= s.y - 0.1 && p.y <= s.y + s.h + 0.12);
  if (ground?.kind === 'bridge') return 'plank';
  if (area.facilities.length && p.y < 0.24) {
    const r = Math.hypot(p.x, p.z);
    if (r > 8.056 && r < 9.281) return Math.min(Math.abs(p.x), Math.abs(p.z)) < 1.6 ? 'plank' : 'water';
  }
  if (ground?.kind === 'lift' || ground?.kind === 'ice') return 'metal';
  if (p.y < 0.34 && area.water.some(contains)) return 'water';
  return 'step';
}
export function weaponCue(id: number): Cue {
  if (id >= 9 && id <= 13) return 'blade';
  if (id === 1 || id === 2) return 'heavy';
  if (id === 4 || id === 14) return 'launch';
  if (id === 5 || id === 6) return 'bow';
  if (id === 7 || id === 8) return 'magic';
  return 'rifle';
}
const events: Partial<Record<Effect['kind'], Cue>> = {
  shot: 'rifle',
  beam: 'magic',
  strike: 'blade',
  heal: 'restore',
  spark: 'hit',
  warn: 'telegraph',
  wedge: 'telegraph',
  freeze: 'shatter',
  pull: 'wind',
  summon: 'magic',
  death: 'hit',
  shock: 'burst',
  burn: 'wind',
  ring: 'magic',
  soak: 'water',
  shield: 'metal',
  portal: 'wind',
  // The room reports a jump when the hero lands.
  jump: 'land',
  dash: 'dash',
  revive: 'restore',
};
/** Boss powers sound like what they throw. A mark is only the star on its way down. */
const powerCues: Record<number, Cue> = {
  [BossId.CinderMarshal]: 'burst',
  [BossId.ThornRegent]: 'blade',
  [BossId.Millbreaker]: 'water',
  [BossId.QuartzMaw]: 'shatter',
  [BossId.RimeMatron]: 'wind',
  [BossId.MoltenColossus]: 'fissure',
  [BossId.TempestRoc]: 'heavy',
  [BossId.PaleAstronomer]: 'burst',
  [BossId.ChainSovereign]: 'metal',
  [BossId.RiftArchitect]: 'burst',
};
// Construction and ordinary hero swaps use the ambient summon effect instead.
export function spellCast(fx: Effect) {
  return (
    (fx.kind === 'bolt' && fx.tower == null) ||
    (fx.kind === 'summon' && (fx.cueKind === 'ability' || fx.cueKind === 'companion'))
  );
}
/** Choose the sound of an effect. The listener's own jumps, landings and dodges already sounded
 * from the predicted body, so name the listener to leave those out. */
export function soundFor(fx: Effect, listener?: string) {
  if (fx.power !== undefined) return fx.kind === 'mark' || fx.kind === 'pull' ? 'wind' : powerCues[fx.power];
  const travel = (fx.kind === 'jump' || fx.kind === 'dash') && fx.weapon == null && fx.ability == null;
  if (travel && fx.owner === listener) return;
  // Player trails can include pellets, chain beams or delayed volleys. The
  // actual discharge is keyed to the input sequence in the weapons mixer.
  const discharge = fx.weapon != null && fx.kind !== 'shield' && fx.kind !== 'dash';
  // DefenseSound plays the reports of defenses. Only a rolling shell is left to this mixer.
  if (fx.tower != null && fx.kind !== 'shock') return;
  if (discharge || fx.impact != null || fx.kind === 'explosion' || spellCast(fx)) return;
  if (fx.hostile && (fx.kind === 'ring' || fx.kind === 'wedge' || fx.kind === 'mark')) return 'telegraph';
  return fx.crit ? 'shatter' : events[fx.kind];
}

export class Foley {
  readonly weapons: WeaponAudio;
  private readonly recorded: RecordedBank;
  private noise: AudioBuffer;
  private room: ConvolverNode;
  private wet: GainNode;
  private occupied = 0;
  private recent = new Map<Cue, number>();
  constructor(
    private readonly context: AudioContext,
    private readonly bus: GainNode,
    private readonly priority: GainNode,
  ) {
    const rate = context.sampleRate;
    this.noise = context.createBuffer(1, rate, rate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.room = context.createConvolver();
    this.room.buffer = openAir(context);
    this.wet = context.createGain();
    this.wet.gain.value = 0.36;
    this.room.connect(this.wet).connect(bus);
    this.recorded = new RecordedBank(context, () => this.weapons.generate());
    this.weapons = new WeaponAudio(context, bus, this.room, this.recorded);
  }
  reverb(enclosed: boolean) {
    transition(this.wet.gain, enclosed ? 0.5 : 0.36, this.context.currentTime, 0.58);
  }
  play(cue: Cue, volume = 1, pan = 0, rate = 1, urgent = false) {
    const ctx = this.context,
      now = ctx.currentTime;
    if (ctx.state !== 'running' || volume < 0.02 || this.occupied >= (urgent ? 23 : 18)) return;
    const gap =
      cue === 'step'
        ? 0.078
        : cue === 'telegraph'
          ? 0.37
          : cue === 'burst'
            ? 0.125
            : cue === 'wind'
              ? 0.09
              : 0.048;
    if (now - (this.recent.get(cue) ?? -1) < gap) return;
    this.recent.set(cue, now);
    this.occupied++;
    const strip = ctx.createStereoPanner();
    strip.pan.value = pan;
    strip.connect(urgent ? this.priority : this.bus);
    strip.connect(this.room);
    const pitch = rate * (0.965 + Math.random() * 0.07);
    const clip = this.recorded.take('cue-' + cue);
    if (clip) {
      const source = ctx.createBufferSource(),
        level = ctx.createGain();
      source.buffer = clip;
      source.playbackRate.value = pitch;
      level.gain.value = volume * recordedGain;
      source.connect(level).connect(strip);
      source.onended = () => {
        source.disconnect();
        level.disconnect();
        strip.disconnect();
        this.occupied--;
      };
      source.start(now);
      return;
    }
    let count = shapes[cue].length;
    for (const [kind, f0, f1, duration, loudness, after = 0, hold = 0] of shapes[cue]) {
      const begin = now + after,
        end = begin + duration;
      const envelope = ctx.createGain(),
        amp = envelope.gain;
      amp.setValueAtTime(0.0001, begin);
      amp.exponentialRampToValueAtTime(Math.max(0.00015, loudness * volume), begin + 0.004);
      // A loaded chain or open sluice sustains its body under the
      // initial crack. Percussive sounds retain the fast falloff.
      if (hold) amp.exponentialRampToValueAtTime(Math.max(0.00015, loudness * volume * 0.41), begin + hold);
      amp.exponentialRampToValueAtTime(0.0001, end);
      envelope.connect(strip);
      let source: AudioBufferSourceNode | OscillatorNode, frequency: AudioParam;
      if (kind === 'noise') {
        const filter = ctx.createBiquadFilter(),
          sample = ctx.createBufferSource();
        sample.buffer = this.noise;
        sample.connect(filter).connect(envelope);
        filter.type = 'lowpass';
        filter.Q.value = 1.6;
        frequency = filter.frequency;
        sample.start(begin, Math.random() * 0.13);
        source = sample;
      } else {
        const oscillator = ctx.createOscillator();
        oscillator.type = kind;
        oscillator.connect(envelope);
        frequency = oscillator.frequency;
        oscillator.start(begin);
        source = oscillator;
      }
      frequency.setValueAtTime(f0 * pitch, begin);
      frequency.exponentialRampToValueAtTime(f1 * pitch, end);
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        if (--count === 0) {
          strip.disconnect();
          this.occupied--;
        }
      };
      source.stop(end + 0.008);
    }
  }
}
