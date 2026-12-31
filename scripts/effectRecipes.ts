import { AbilityId } from '../packages/content/ids';
import type { Clip, Layer, Weight } from './effectMixer';

/** Each recipe layers a few recordings: the attack, the body, the material and a tail. */
export interface Recipe {
  takes: number;
  /** Generated effect whose level the combat mix was balanced around. */
  like: string;
  /** Extra level against that effect, in decibels. */
  lift?: number;
  make: (take: number) => Clip;
}
type Options = Omit<Layer, 'file' | 'gain'>;
const l = (file: string, gain: number, options: Options = {}): Layer => ({ file, gain, ...options });
const pick = <T>(list: readonly T[], take: number) => list[take % list.length];
const sub = (first: number, last: number, seconds: number, gain: number, at = 0): Weight => ({
  first,
  last,
  seconds,
  gain,
  at,
});
const clip = (seconds: number, layers: Layer[], weight?: Weight, stereo = false): Clip => ({
  seconds,
  layers,
  weight,
  stereo,
});
const wide = (seconds: number, layers: Layer[], weight?: Weight) => clip(seconds, layers, weight, true);

type Shot = readonly [file: string, from: number];
const gun = ([file, from]: Shot, gain: number, options: Options = {}) =>
  l('gun/' + file + '.wav', gain, { from, ...options });
const near = {
  rifle: [
    ['D_32P', 0.7],
    ['D_32P', 5.645],
    ['C_28P', 3.255],
    ['C_28P', 6.02],
  ],
  burst: [
    ['C_27P', 0.265],
    ['C_27P', 0.645],
    ['C_27P', 5.74],
  ],
  shotgun: [
    ['O_21P', 0.43],
    ['O_21P', 3.465],
    ['K_22P', 7.445],
  ],
  slug: [
    ['N_30P', 1.695],
    ['N_30P', 4.96],
  ],
  sniper: [
    ['M_21P', 1.03],
    ['M_21P', 5.015],
    ['W_29P', 5.66],
  ],
  fast: [
    ['P_30P', 0.965],
    ['P_30P', 4.385],
    ['P_30P', 8.24],
    ['P_30P', 11.42],
  ],
  small: [
    ['G_31P', 0.31],
    ['G_31P', 3.5],
    ['G_31P', 6.725],
    ['X_39P', 1.405],
  ],
} satisfies Record<string, Shot[]>;
const far = {
  rifle: [
    ['D_24P', 0.545],
    ['D_24P', 3.91],
    ['C_31P', 4.415],
    ['C_31P', 0.335],
  ],
  shotgun: [
    ['O_17P', 0.69],
    ['O_17P', 3.705],
    ['K_17P', 0.905],
  ],
  sniper: [
    ['M_26P', 1.135],
    ['M_26P', 6.1],
    ['W_24P', 0.755],
  ],
} satisfies Record<string, Shot[]>;

const swish: Record<'dagger' | 'sword' | 'heavy', Shot[]> = {
  dagger: [0.545, 1.045, 2.21].map((from) => ['medieval/Dagger Swing.wav', from]),
  sword: [3.335, 4.07, 6.97].map((from) => ['medieval/Seax Swing.wav', from]),
  heavy: [1.63, 2.55, 3.515].map((from) => ['medieval/Axe Swing.wav', from]),
};
const swing = (kind: keyof typeof swish, take: number, gain: number, options: Options = {}) => {
  const [file, from] = pick(swish[kind], take);
  return l(file, gain, { from: from - 0.1, loose: true, seconds: 0.4, fadeIn: 0.03, ...options });
};
const clash = (n: number, gain: number, options: Options = {}) =>
  l(`sword/sword_clash.${n}.ogg`, gain, {
    from: [0, 0.16, 0.03, 0.11, 0.04, 0.125, 0.215, 0.12, 0.145, 0.175, 0.205][n],
    ...options,
  });
const punch = (n: number, gain: number, options: Options = {}) =>
  l(`impact/impactPunch_heavy_00${n % 5}.mp3`, gain, options);
const crackle = (gain: number, options: Options = {}) =>
  l('fire/fire-1_0.ogg', gain, { from: 0.25, loose: true, seconds: 1, high: 500, fadeIn: 0.05, ...options });
const spark = (from: number, gain: number, options: Options = {}) =>
  l('spell/electricspell.ogg', gain, { from, loose: true, seconds: 0.5, high: 250, drive: 2, ...options });
const glass = (n: number, gain: number, options: Options = {}) =>
  l(`impact/impactGlass_medium_00${n % 5}.mp3`, gain, options);
const ice = (name: string, gain: number, options: Options = {}) =>
  l(`ice/LedasLuzta${name}.ogg`, gain, options);
const kit = (name: string, gain: number, options: Options = {}) => l(`kit/${name}.wav`, gain, options);
const bang = (name: string, gain: number, options: Options = {}) => l(`bang/${name}.ogg`, gain, options);
const slime = (n: number, gain: number, options: Options = {}) =>
  l(`slime/slime_${String(n).padStart(2, '0')}.ogg`, gain, options);
const air = (gain: number, options: Options = {}) =>
  l('sfx2/sfx100v2_air_01.ogg', gain, { from: 0.35, loose: true, seconds: 0.8, fadeIn: 0.15, ...options });
const stones = (n: number, gain: number, options: Options = {}) =>
  l(`rpg/stones_0${(n % 4) + 1}.ogg`, gain, options);
const latch = (gain: number, options: Options = {}) => l('foley/metalLatch.mp3', gain, options);
const thunder = (gain: number, options: Options = {}) =>
  l('sfx2/sfx100v2_thunder_01.ogg', gain, {
    from: 0.75,
    loose: true,
    seconds: 1.4,
    fadeIn: 0.02,
    ...options,
  });
const bell = (gain: number, options: Options = {}) => l('impact/impactBell_heavy_001.mp3', gain, options);

const bowShot = [0.235, 0.94, 1.93];
const boltShot = [0.335, 0.85, 1.94];

function explosion(take: number, seconds = 1.5): Clip {
  return wide(
    seconds,
    [
      bang(pick(['cannon_01', 'cannon_02', 'cannon_04'], take), 0.9, { speed: 0.72, drive: 1.8 }),
      gun(pick(near.slug, take), 0.6, { speed: 0.7, seconds: 0.6 }),
      l(`scifi/explosionCrunch_00${pick([3, 1, 2], take)}.mp3`, 0.4, { seconds: 1.3, high: 60 }),
      stones(take, 0.24, { at: 0.16, pan: 0.4 }),
      stones(take + 2, 0.18, { at: 0.31, pan: -0.45 }),
      crackle(0.13, { at: 0.2, seconds: 1.2 }),
    ],
    sub(84, 30, 0.7, 0.6),
  );
}

export const weaponRecipes: Record<string, Recipe> = {
  rifle: {
    takes: 4,
    like: 'rifle',
    make: (i) =>
      clip(
        0.62,
        [
          gun(near.rifle[i], 0.9, { seconds: 0.34, drive: 1.5 }),
          gun(far.rifle[i], 0.42, { seconds: 0.6 }),
          punch(i, 0.3, { seconds: 0.14, speed: 1.25 }),
          latch(0.07, { at: 0.055, speed: 1.05, pan: 0.2 }),
        ],
        sub(128, 48, 0.13, 0.4),
      ),
  },
  burstRound: {
    takes: 3,
    like: 'burstRound',
    make: (i) =>
      clip(
        0.42,
        [gun(near.burst[i], 0.95, { seconds: 0.3, drive: 1.5 }), punch(i + 2, 0.28, { seconds: 0.12 })],
        sub(140, 55, 0.1, 0.34),
      ),
  },
  shotgun: {
    takes: 3,
    like: 'shotgun',
    make: (i) =>
      clip(
        0.98,
        [
          gun(near.shotgun[i], 0.95, { seconds: 0.5, drive: 1.7, speed: 0.94 }),
          gun(far.shotgun[i], 0.5, { seconds: 0.9 }),
          kit('mechanical-slider-heavy', 0.13, { at: 0.36, seconds: 0.2, pan: 0.15 }),
          kit('mechanical-latch-heavy', 0.16, { at: 0.55, pan: 0.15 }),
        ],
        sub(96, 36, 0.26, 0.62),
      ),
  },
  slug: {
    takes: 2,
    like: 'slug',
    make: (i) =>
      clip(
        0.98,
        [
          gun(near.slug[i], 1, { seconds: 0.55, drive: 1.9, speed: 0.84 }),
          gun(far.shotgun[i], 0.45, { seconds: 0.9, speed: 0.85 }),
          bang('cannon_03', 0.4, { speed: 0.85, seconds: 0.5 }),
          kit('mechanical-latch-heavy', 0.16, { at: 0.55, pan: 0.15 }),
        ],
        sub(84, 32, 0.34, 0.75),
      ),
  },
  sniper: {
    takes: 3,
    like: 'sniper',
    make: (i) =>
      clip(
        1.35,
        [
          gun(near.sniper[i], 1, { seconds: 0.6, drive: 1.9, speed: 0.92 }),
          gun(far.sniper[i], 0.62, { seconds: 1.3, speed: 0.92 }),
          kit('mechanical-slider-light', 0.09, { at: 0.55, seconds: 0.2, pan: 0.15 }),
          latch(0.12, { at: 0.8, speed: 0.85, pan: 0.15 }),
        ],
        sub(100, 34, 0.3, 0.6),
      ),
  },
  rail: {
    takes: 2,
    like: 'rail',
    make: (i) =>
      wide(
        1.35,
        [
          gun(near.sniper[i], 0.9, { seconds: 0.5, drive: 2.2, speed: 0.8 }),
          spark(4.9, 0.4, { seconds: 0.45, speed: 1.25, pan: 0.3 }),
          spark(18.75, 0.34, { at: 0.06, seconds: 0.4, speed: 1.5, pan: -0.35 }),
          l('scifi/laserLarge_000.mp3', 0.28, { speed: 0.7, seconds: 0.7, high: 90 }),
          gun(far.sniper[i], 0.5, { seconds: 1.25 }),
          thunder(0.2, { at: 0.05, seconds: 1.1 }),
        ],
        sub(94, 30, 0.42, 0.7),
      ),
  },
  minigun: {
    takes: 4,
    like: 'minigun',
    make: (i) =>
      clip(
        0.34,
        [
          gun(near.fast[i], 0.95, { seconds: 0.2, drive: 1.6 }),
          gun(near.small[i], 0.4, { seconds: 0.26, speed: 0.85 }),
          latch(0.06, { at: 0.026, speed: 1.3 }),
        ],
        sub(120, 58, 0.08, 0.36),
      ),
  },
  overdrive: {
    takes: 4,
    like: 'overdrive',
    make: (i) =>
      clip(
        0.3,
        [
          gun(near.fast[(i + 1) % 4], 0.95, { seconds: 0.17, drive: 2, speed: 1.12 }),
          gun(near.small[i], 0.45, { seconds: 0.22 }),
          spark(4.9 + i * 0.09, 0.16, { seconds: 0.12, speed: 1.6 }),
        ],
        sub(142, 66, 0.07, 0.32),
      ),
  },
  rocket: {
    takes: 2,
    like: 'rocket',
    make: (i) =>
      wide(
        1.15,
        [
          bang(pick(['cannon_03', 'cannon_05'], i), 0.8, { speed: 0.8, seconds: 0.5, drive: 1.6 }),
          l('sfx2/sfx100v2_air_02.ogg', 0.6, { at: 0.02, speed: 0.7, seconds: 1.05 }),
          l('scifi/thrusterFire_002.mp3', 0.5, { from: 1.1, at: 0.03, seconds: 1.05, loose: true, high: 90 }),
          kit('whoosh-slow-medium', 0.3, { at: 0.02, seconds: 0.9, speed: 0.9, pan: -0.25 }),
        ],
        sub(88, 34, 0.32, 0.6),
      ),
  },
  barrage: {
    takes: 2,
    like: 'barrage',
    make: (i) =>
      wide(
        1.2,
        [0, 1, 2].flatMap((n) => [
          bang(pick(['cannon_03', 'cannon_05', 'cannon_04'], i + n), 0.75, {
            at: n * 0.067,
            speed: 0.86 + n * 0.05,
            seconds: 0.45,
            pan: (n - 1) * 0.4,
          }),
          l('sfx2/sfx100v2_air_02.ogg', 0.4, {
            at: 0.02 + n * 0.067,
            speed: 0.75 + n * 0.09,
            seconds: 0.9,
            pan: (n - 1) * 0.5,
          }),
        ]),
        sub(90, 36, 0.3, 0.55),
      ),
  },
  bow: {
    takes: 3,
    like: 'bow',
    make: (i) =>
      clip(0.55, [
        l('medieval/Scythian Recurve Shoot.wav', 0.95, { from: bowShot[i], seconds: 0.4 }),
        l('medieval/English Longbow Shoot.wav', 0.45, { from: [0.125, 0.8, 1.275][i], seconds: 0.35 }),
        kit('whoosh-fast-medium', 0.24, { at: 0.03, speed: 1.1, high: 500 }),
        punch(i, 0.2, { seconds: 0.12, speed: 1.3 }),
      ]),
  },
  volley: {
    takes: 2,
    like: 'volley',
    make: (i) =>
      wide(0.85, [
        l('medieval/Scythian Recurve Shoot.wav', 0.9, { from: bowShot[i], seconds: 0.4 }),
        ...[0, 1, 2, 3].map((n) =>
          l('medieval/Scythian Recurve Heavy Arrow Pass.wav', 0.42, {
            from: [0.725, 1.445, 2.125, 2.735][n] - 0.1,
            loose: true,
            fadeIn: 0.04,
            at: 0.03 + n * 0.05,
            seconds: 0.35,
            speed: 1 + n * 0.07,
            pan: (n - 1.5) * 0.45,
          }),
        ),
        kit('whoosh-medium-medium', 0.3, { at: 0.02, high: 300 }),
      ]),
  },
  crossbow: {
    takes: 3,
    like: 'crossbow',
    make: (i) =>
      clip(0.6, [
        l('medieval/Crossbow Shoot.wav', 1, { from: boltShot[i], seconds: 0.42 }),
        l(`metal/metal_spring_0${(i % 2) + 1}.ogg`, 0.14, { seconds: 0.3 }),
        punch(i + 1, 0.3, { seconds: 0.14, speed: 1.2 }),
        kit('whoosh-fast-hard', 0.2, { at: 0.03, high: 500 }),
      ]),
  },
  bolt: {
    takes: 2,
    like: 'bolt',
    make: (i) =>
      clip(
        0.7,
        [
          l('medieval/Crossbow Shoot.wav', 0.9, { from: boltShot[i + 1], seconds: 0.42, speed: 0.92 }),
          bang('shot_02', 0.4, { seconds: 0.35 }),
          l('rpg/spell_fire_06.ogg', 0.42, { at: 0.02, seconds: 0.6 }),
          punch(i, 0.3, { seconds: 0.16 }),
        ],
        sub(110, 52, 0.12, 0.3),
      ),
  },
  orb: {
    takes: 2,
    like: 'orb',
    make: (i) =>
      wide(
        0.95,
        [
          kit(pick(['whoosh-medium-medium', 'whoosh-medium-soft'], i), 0.65, { speed: 0.82 }),
          l(`scifi/forceField_00${i + 1}.mp3`, 0.36, { seconds: 0.7, speed: 0.8, high: 120 }),
          kit('shimmer-short-soft', 0.13, { at: 0.03, speed: 0.75, pan: 0.35 }),
          glass(i, 0.16, { speed: 0.8, pan: -0.3 }),
          punch(i, 0.36, { seconds: 0.25 }),
        ],
        sub(105, 48, 0.22, 0.4),
      ),
  },
  channel: {
    takes: 2,
    like: 'channel',
    make: (i) =>
      clip(0.42, [
        l('scifi/forceField_003.mp3', 0.5, {
          from: 0.05 + i * 0.08,
          loose: true,
          seconds: 0.4,
          fadeIn: 0.03,
        }),
        spark(5.05 + i * 0.13, 0.3, { seconds: 0.38, fadeIn: 0.03 }),
        air(0.3, { from: 0.4 + i * 0.2, seconds: 0.4, fadeIn: 0.05 }),
      ]),
  },
  wand: {
    takes: 3,
    like: 'wand',
    make: (i) =>
      clip(
        0.42,
        [
          spark(4.93 + i * 0.13, 0.6, { seconds: 0.28, speed: 1.2 }),
          kit('whoosh-fast-hard', 0.4, { speed: 1.05 }),
          glass(i + 1, 0.2, { speed: 1.25, seconds: 0.35 }),
          bang('shot_03', 0.28, { seconds: 0.15, speed: 1.3, high: 200 }),
        ],
        sub(130, 62, 0.1, 0.24),
      ),
  },
  nova: {
    takes: 2,
    like: 'nova',
    make: (i) =>
      wide(
        1.05,
        [
          spark(4.93, 0.55, { seconds: 0.5, pan: -0.4 }),
          spark(18.8, 0.45, { at: 0.07, seconds: 0.45, speed: 1.2, pan: 0.45 }),
          bang(pick(['cannon_04', 'cannon_05'], i), 0.5, { seconds: 0.5, speed: 0.85 }),
          kit('whoosh-medium-hard', 0.4, {}),
          kit('shimmer-medium-soft', 0.1, { at: 0.05, speed: 0.8 }),
        ],
        sub(92, 38, 0.36, 0.55),
      ),
  },
  greatsword: {
    takes: 3,
    like: 'greatsword',
    make: (i) =>
      clip(0.62, [
        swing('heavy', i, 0.9, { seconds: 0.55, speed: 0.78 }),
        kit('whoosh-medium-hard', 0.45, { speed: 0.85 }),
        l(`sword/sword.${[1, 5, 8][i]}.ogg`, 0.24, { from: 0.1, loose: true, seconds: 0.5, speed: 0.8 }),
      ]),
  },
  cleave: {
    takes: 2,
    like: 'cleave',
    make: (i) =>
      wide(
        0.85,
        [
          swing('heavy', i, 0.7, { seconds: 0.4, speed: 0.72, pan: -0.2 }),
          l('metal/metal_slam_01.ogg', 0.45, { at: 0.13, speed: 0.8 }),
          l(`sfx/slam_0${i + 1}.ogg`, 0.7, { at: 0.13 }),
          stones(i, 0.26, { at: 0.17, pan: 0.35 }),
        ],
        sub(88, 36, 0.32, 0.6, 0.13),
      ),
  },
  daggers: {
    takes: 3,
    like: 'daggers',
    make: (i) =>
      clip(0.3, [
        swing('dagger', i, 0.95, { seconds: 0.26, speed: 1.15 }),
        l(`foley/knifeSlice${i % 2 ? '2' : ''}.mp3`, 0.24, {
          from: 0.12,
          loose: true,
          seconds: 0.2,
          speed: 1.2,
        }),
      ]),
  },
  shadow: {
    takes: 2,
    like: 'shadow',
    make: (i) =>
      wide(0.55, [
        swing('dagger', i, 0.85, { seconds: 0.3, pan: -0.45 }),
        swing('dagger', i + 1, 0.85, { at: 0.06, seconds: 0.3, speed: 0.9, pan: 0.45 }),
        kit('reverse-whoosh-short-soft', 0.34, { speed: 0.8 }),
        air(0.24, { seconds: 0.5, speed: 0.7, fadeIn: 0.05 }),
      ]),
  },
  scythe: {
    takes: 3,
    like: 'scythe',
    make: (i) =>
      clip(0.52, [
        swing('sword', i, 0.9, { seconds: 0.45, speed: 0.85 }),
        l(`foley/drawKnife${i + 1}.mp3`, 0.2, { seconds: 0.35, speed: 0.8 }),
        kit('whoosh-fast-medium', 0.3, { speed: 0.8 }),
      ]),
  },
  reap: {
    takes: 2,
    like: 'reap',
    make: (i) =>
      wide(0.85, [
        swing('sword', i, 0.8, { seconds: 0.5, speed: 0.72, pan: -0.3 }),
        kit('whoosh-slow-soft', 0.45, { speed: 1.1, pan: 0.2 }),
        kit('reverse-whoosh-short-strong', 0.3, { speed: 0.7 }),
        l('foley/drawKnife1.mp3', 0.2, { at: 0.08, speed: 0.7, pan: 0.35 }),
      ]),
  },
  hammer: {
    takes: 3,
    like: 'hammer',
    make: (i) =>
      clip(0.62, [
        swing('heavy', i, 0.8, { seconds: 0.58, speed: 0.62 }),
        kit('whoosh-medium-hard', 0.55, { speed: 0.72 }),
        l('foley/dropLeather.mp3', 0.16, { speed: 0.8 }),
      ]),
  },
  quake: {
    takes: 2,
    like: 'quake',
    make: (i) =>
      wide(
        1.15,
        [
          swing('heavy', i, 0.45, { seconds: 0.35, speed: 0.62 }),
          l(`impact/impactMining_00${i + 1}.mp3`, 0.75, { at: 0.12, high: 55 }),
          l(`sfx/slam_0${i + 2}.ogg`, 0.75, { at: 0.12, speed: 0.85 }),
          bang('cannon_04', 0.4, { at: 0.12, speed: 0.7 }),
          stones(i, 0.32, { at: 0.18, pan: -0.45 }),
          stones(i + 2, 0.28, { at: 0.29, pan: 0.45 }),
        ],
        sub(76, 29, 0.5, 0.8, 0.12),
      ),
  },
  sword: {
    takes: 3,
    like: 'sword',
    make: (i) =>
      clip(0.42, [
        swing('sword', i, 0.9, { seconds: 0.36, speed: 1.05 }),
        l(`sword/sword.${[4, 6, 7][i]}.ogg`, 0.32, { seconds: 0.34 }),
      ]),
  },
  block: {
    takes: 2,
    like: 'block',
    make: (i) =>
      clip(0.5, [
        l(`impact/impactPlate_medium_00${i}.mp3`, 0.7),
        l('foley/clothBelt.mp3', 0.25, { seconds: 0.25 }),
        l(`metal/metal_hit_0${i + 1}.ogg`, 0.24, { speed: 0.8 }),
      ]),
  },
  grenade: {
    takes: 2,
    like: 'grenade',
    make: (i) =>
      clip(
        0.6,
        [
          bang(pick(['cannon_05', 'cannon_03'], i), 0.8, { seconds: 0.4, speed: 1.1, low: 3800 }),
          l('sfx/plop_01.ogg', 0.4, { speed: 0.6 }),
          punch(i, 0.5, { seconds: 0.2 }),
          kit('mechanical-latch-light', 0.18, { at: 0.12 }),
        ],
        sub(104, 48, 0.18, 0.5),
      ),
  },
  remote: {
    takes: 1,
    like: 'remote',
    make: () => clip(0.22, [kit('mechanical-switch-heavy', 0.9), latch(0.3, { at: 0.03, speed: 1.3 })]),
  },
  tension: {
    takes: 1,
    like: 'tension',
    make: () =>
      clip(0.55, [
        l('medieval/Scythian Recurve Draw.wav', 0.8, {
          from: 10.6,
          loose: true,
          seconds: 0.55,
          fadeIn: 0.04,
        }),
        l('metal/wood_squeak_01.ogg', 0.3, { seconds: 0.5, speed: 0.8, fadeIn: 0.05 }),
      ]),
  },
  charge: {
    takes: 1,
    like: 'charge',
    make: () =>
      clip(0.62, [
        latch(0.6),
        kit('riser-1s-soft', 0.6, { from: 0.35, loose: true, seconds: 0.6, fadeIn: 0.1, high: 150 }),
        spark(5.1, 0.24, { at: 0.12, seconds: 0.5, fadeIn: 0.2 }),
      ]),
  },
  eject: {
    takes: 2,
    like: 'eject',
    make: (i) =>
      clip(0.42, [
        latch(0.7, { speed: 0.95 }),
        kit('mechanical-slider-light', 0.4, { at: 0.06, seconds: 0.2 }),
        l(`metal/metal_hit_0${i + 3}.ogg`, 0.34, { at: 0.17, speed: 0.9, seconds: 0.2 }),
      ]),
  },
  shells: {
    takes: 1,
    like: 'shells',
    make: () =>
      clip(0.42, [
        kit('mechanical-latch-heavy', 0.7),
        l('foley/metalClick.mp3', 0.4, { from: 0.24, at: 0.09 }),
        kit('mechanical-latch-light', 0.6, { at: 0.19 }),
      ]),
  },
  windlass: {
    takes: 1,
    like: 'windlass',
    make: () =>
      clip(0.48, [
        kit('mechanical-ratchet-heavy', 0.8, { seconds: 0.45 }),
        l('medieval/Crossbow Set Nut Against Sear.wav', 0.5, { from: 0.2, at: 0.28 }),
      ]),
  },
  battery: {
    takes: 1,
    like: 'battery',
    make: () =>
      clip(0.48, [
        l('metal/metal_close_01.ogg', 0.6, { seconds: 0.4 }),
        kit('mechanical-lock-heavy', 0.5, { at: 0.16 }),
        spark(5.2, 0.14, { at: 0.2, seconds: 0.22, fadeIn: 0.05 }),
      ]),
  },
  chamber: {
    takes: 2,
    like: 'chamber',
    make: (i) =>
      clip(0.26, [
        kit('mechanical-lock-heavy', 0.7),
        l(`metal/metal_hit_0${i + 1}.ogg`, 0.45, { seconds: 0.2, speed: 0.8 }),
        punch(i, 0.24, { seconds: 0.1 }),
      ]),
  },
};

export const contactRecipes: Record<string, Recipe> = {
  flesh: {
    takes: 4,
    like: 'flesh',
    make: (i) =>
      clip(
        0.3,
        [
          punch(i, 0.9, { seconds: 0.24 }),
          l(`impact/impactSoft_heavy_00${i}.mp3`, 0.5, { seconds: 0.2 }),
          slime(pick([2, 4, 7, 16], i), 0.17, { seconds: 0.2, high: 300 }),
          l(`impact/impactWood_medium_00${i}.mp3`, 0.22, { seconds: 0.08, high: 700 }),
        ],
        sub(120, 58, 0.09, 0.24),
      ),
  },
  armor: {
    takes: 4,
    like: 'armor',
    make: (i) =>
      clip(0.48, [
        l(`impact/impactPlate_heavy_00${i}.mp3`, 0.75, { seconds: 0.4 }),
        l(`metal/metal_hit_0${i + 1}.ogg`, 0.45, { seconds: 0.35 }),
        clash([2, 4, 5, 10][i], 0.24, { seconds: 0.42, speed: 0.9 }),
        punch(i, 0.42, { seconds: 0.18 }),
      ]),
  },
  shield: {
    takes: 3,
    like: 'shield',
    make: (i) =>
      clip(0.55, [
        clash([1, 6, 8][i], 0.55, { speed: 0.72, seconds: 0.5 }),
        l(`impact/impactPlank_medium_00${i}.mp3`, 0.7),
        l(`impact/impactPlate_medium_00${i}.mp3`, 0.6),
      ]),
  },
  wood: {
    takes: 3,
    like: 'wood',
    make: (i) =>
      clip(0.4, [
        l(`metal/wood_hit_0${i + 2}.ogg`, 0.8),
        l(`impact/impactWood_heavy_00${i}.mp3`, 0.7),
        l(`metal/wood_cracking_0${i + 1}.ogg`, 0.22, { at: 0.02, seconds: 0.35 }),
      ]),
  },
  vital: {
    takes: 2,
    like: 'vital',
    make: (i) =>
      clip(0.26, [
        glass(i, 0.6, { speed: 1.5, seconds: 0.22 }),
        l(`metal/metal_hit_0${i + 4}.ogg`, 0.4, { speed: 1.35, seconds: 0.2 }),
        punch(i, 0.3, { seconds: 0.1, speed: 1.3 }),
      ]),
  },
  critical: {
    takes: 2,
    like: 'critical',
    make: (i) =>
      clip(
        0.62,
        [
          glass(i + 2, 0.5, { speed: 1.2 }),
          clash([3, 7][i], 0.45, { speed: 1.15, seconds: 0.55 }),
          punch(i + 3, 0.7, { seconds: 0.25 }),
          gun(near.small[i], 0.24, { seconds: 0.12, high: 400 }),
        ],
        sub(110, 44, 0.2, 0.42),
      ),
  },
  fracture: {
    takes: 2,
    like: 'fracture',
    make: (i) =>
      wide(
        0.8,
        [
          l('metal/metal_slam_01.ogg', 0.6),
          clash([5, 9][i], 0.5, { speed: 0.8 }),
          l(`metal/metal_falling_0${i + 1}.ogg`, 0.32, { at: 0.08, seconds: 0.7, pan: 0.35 }),
          l(`metal/metal_sheet_0${i + 1}.ogg`, 0.34, { at: 0.02, pan: -0.35 }),
          bang('cannon_05', 0.3, { seconds: 0.3 }),
        ],
        sub(96, 42, 0.24, 0.45),
      ),
  },
  interrupt: {
    takes: 2,
    like: 'interrupt',
    make: (i) =>
      clip(
        0.45,
        [
          clash([4, 10][i], 0.7, { speed: 1.05 }),
          bang('shot_02', 0.4, { seconds: 0.2 }),
          punch(i, 0.5, { seconds: 0.18 }),
        ],
        sub(116, 50, 0.14, 0.3),
      ),
  },
  fallen: {
    takes: 3,
    like: 'fallen',
    make: (i) =>
      clip(
        0.72,
        [
          l(`impact/impactSoft_heavy_00${i + 1}.mp3`, 0.8, { at: 0.02 }),
          l(`metal/wood_falling_0${i + 1}.ogg`, 0.34, { at: 0.14, seconds: 0.5 }),
          l(`rpg/chain_0${i + 1}.ogg`, 0.13, { at: 0.08, seconds: 0.4 }),
          slime(pick([5, 9, 13], i), 0.2, { seconds: 0.35 }),
          stones(i, 0.2, { at: 0.2 }),
          punch(i + 1, 0.55, { at: 0.17, speed: 0.85 }),
        ],
        sub(92, 40, 0.24, 0.35, 0.16),
      ),
  },
  collapse: {
    takes: 2,
    like: 'collapse',
    make: (i) =>
      wide(
        1.85,
        [
          bang(pick(['cannon_02', 'cannon_01'], i), 0.7, { speed: 0.6, seconds: 1.4 }),
          kit('cinematic-slam-big', 0.35, { high: 50, seconds: 1.6 }),
          l('impact/impactMining_001.mp3', 0.6),
          ...[0.12, 0.25, 0.4, 0.6, 0.82].map((at, n) =>
            stones(n + i, 0.42 - n * 0.05, { at, speed: 0.8, pan: n % 2 ? 0.45 : -0.45 }),
          ),
          l('metal/metal_falling_01.ogg', 0.24, { at: 0.35, speed: 0.8, seconds: 1.2 }),
        ],
        sub(74, 27, 1, 0.75),
      ),
  },
  flame: {
    takes: 2,
    like: 'flame',
    make: (i) =>
      wide(
        0.75,
        [
          l(`rpg/spell_fire_0${pick([6, 4], i)}.ogg`, 0.85, { seconds: 0.7 }),
          l('sfx2/sfx100v2_air_02.ogg', 0.45, { speed: 0.75, seconds: 0.6 }),
          crackle(0.3, { from: 0.25 + i * 1.3, seconds: 0.7, pan: 0.3 }),
        ],
        sub(98, 48, 0.2, 0.35),
      ),
  },
  frost: {
    takes: 2,
    like: 'frost',
    make: (i) =>
      wide(0.65, [
        ice(pick(['', '4'], i), 0.7, { seconds: 0.6 }),
        glass(i, 0.4, { speed: 1.3, pan: 0.4 }),
        glass(i + 2, 0.3, { at: 0.05, speed: 1.6, pan: -0.4 }),
        air(0.16, { seconds: 0.5, high: 900, fadeIn: 0.03 }),
      ]),
  },
  lightning: {
    takes: 2,
    like: 'lightning',
    make: (i) =>
      wide(
        0.6,
        [
          bang(pick(['shot_01', 'shot_02'], i), 0.55, { speed: 1.4, seconds: 0.12, high: 350 }),
          spark(4.93, 0.75, { seconds: 0.45, pan: i ? 0.3 : -0.3 }),
          spark(18.8 + i * 0.1, 0.45, { at: 0.08, seconds: 0.4, speed: 1.3, pan: i ? -0.45 : 0.45 }),
        ],
        sub(112, 50, 0.16, 0.25),
      ),
  },
  venom: {
    takes: 2,
    like: 'venom',
    make: (i) =>
      wide(0.6, [
        slime(pick([4, 10], i), 0.75),
        l(`slime/bubble_0${i + 1}.ogg`, 0.45, { at: 0.06, pan: 0.35 }),
        l('sfx2/sfx100v2_air_03.ogg', 0.3, { high: 700 }),
        slime(pick([12, 14], i), 0.35, { at: 0.14, speed: 0.8, pan: -0.35 }),
      ]),
  },
  blast: { takes: 3, like: 'blast', make: (i) => explosion(i) },
};

const cast = (
  seconds: number,
  like: 'orb' | 'flame' | 'frost' | 'lightning' | 'venom',
  layers: Layer[],
  weight?: Weight,
  lift = 1,
): Recipe => ({ takes: 1, like, lift, make: () => wide(seconds, layers, weight) });

/** One cast for each ability. Later impacts have their own confirmed effects. */
export const abilityRecipes: Record<number, Recipe> = {
  [AbilityId.ShieldRush]: cast(
    0.9,
    'orb',
    [
      kit('whoosh-fast-hard', 0.5, { speed: 0.8, pan: -0.25 }),
      l('impact/impactPlate_heavy_002.mp3', 0.75, { at: 0.06 }),
      clash(6, 0.45, { at: 0.06, speed: 0.65, seconds: 0.8 }),
      l('sfx/slam_01.ogg', 0.5, { at: 0.06 }),
    ],
    sub(92, 40, 0.28, 0.55, 0.06),
  ),
  [AbilityId.IronOath]: cast(
    1.3,
    'orb',
    [
      l('impact/impactPlate_heavy_004.mp3', 0.6, { speed: 0.8 }),
      l('sfx/gong_01.ogg', 0.45, { speed: 0.8, seconds: 1.25 }),
      clash(7, 0.35, { speed: 0.6, pan: 0.3 }),
      l('scifi/forceField_000.mp3', 0.22, { at: 0.08, seconds: 1.1, speed: 0.7, fadeIn: 0.1 }),
    ],
    sub(80, 46, 0.5, 0.4),
  ),
  [AbilityId.WarHorn]: cast(
    1.7,
    'orb',
    [
      ...[1, 1.5, 0.997].map((ratio, n) =>
        l('rpg/creature_roar_01.ogg', n === 1 ? 0.3 : 0.6, {
          speed: 0.42 * ratio,
          low: 900,
          seconds: 1.6,
          fadeIn: 0.08,
          pan: (n - 1) * 0.4,
        }),
      ),
      kit('cinematic-drum-big', 0.5, { high: 55, seconds: 1.2 }),
      punch(0, 0.4),
    ],
    sub(98, 65, 0.6, 0.35),
  ),
  [AbilityId.Earthsplitter]: cast(
    1.5,
    'orb',
    [
      l('impact/impactMining_003.mp3', 0.7),
      l('sfx/slam_02.ogg', 0.7, { speed: 0.8 }),
      ...[0.09, 0.2, 0.32, 0.46, 0.62].map((at, n) =>
        stones(n, 0.5 - n * 0.06, { at, speed: 0.72 + n * 0.05, pan: n % 2 ? 0.4 : -0.4 }),
      ),
      l('metal/wood_cracking_02.ogg', 0.3, { at: 0.05, speed: 0.6 }),
    ],
    sub(74, 28, 0.8, 0.8),
  ),
  [AbilityId.Hoarfrost]: cast(
    1.35,
    'frost',
    [
      ice('33', 0.85, { seconds: 1.2 }),
      l('impact/impactGlass_heavy_001.mp3', 0.45),
      glass(0, 0.35, { at: 0.06, speed: 1.25, pan: 0.5 }),
      glass(2, 0.3, { at: 0.14, speed: 1.5, pan: -0.5 }),
      air(0.26, { seconds: 1.2, high: 700, fadeIn: 0.05 }),
    ],
    sub(90, 42, 0.3, 0.4),
  ),
  [AbilityId.ForkedSpark]: cast(
    1.2,
    'lightning',
    [
      bang('shot_01', 0.6, { speed: 1.3, seconds: 0.15, high: 250 }),
      spark(4.93, 0.7, { seconds: 0.5, pan: -0.2 }),
      spark(18.8, 0.45, { at: 0.13, seconds: 0.4, speed: 1.3, pan: 0.5 }),
      spark(5.3, 0.36, { at: 0.26, seconds: 0.35, speed: 1.5, pan: -0.55 }),
      thunder(0.4, { seconds: 1.1 }),
    ],
    sub(104, 42, 0.24, 0.4),
  ),
  [AbilityId.SunPrism]: cast(
    1.2,
    'flame',
    [
      l('scifi/laserLarge_002.mp3', 0.4, { speed: 0.6, high: 90 }),
      l('rpg/spell_fire_03.ogg', 0.7, { from: 0.05, seconds: 1.1 }),
      kit('shimmer-medium-bright', 0.14, { speed: 0.7, pan: 0.35 }),
      kit('whoosh-medium-hard', 0.4),
    ],
    sub(110, 52, 0.35, 0.4),
  ),
  [AbilityId.Singularity]: cast(
    1.5,
    'lightning',
    [
      kit('reverse-whoosh-medium-strong', 0.6, { speed: 0.75 }),
      l('scifi/lowFrequency_explosion_000.mp3', 0.6, { speed: 0.8, high: 50 }),
      l('scifi/forceField_004.mp3', 0.4, { speed: 0.5, seconds: 1.4, fadeIn: 0.1 }),
      spark(18.8, 0.25, { at: 0.2, seconds: 0.7, speed: 0.7 }),
    ],
    sub(120, 26, 1.1, 0.7),
  ),
  [AbilityId.ScatterCharge]: cast(
    0.6,
    'flame',
    [
      kit('mechanical-latch-heavy', 0.5),
      kit('whoosh-fast-hard', 0.6, { at: 0.03, speed: 0.85 }),
      l('rpg/spell_fire_06.ogg', 0.35, { at: 0.04, seconds: 0.45 }),
    ],
    undefined,
    0,
  ),
  [AbilityId.FieldRepair]: cast(1.1, 'orb', [
    l('metal/hammer_01.ogg', 0.55),
    l('metal/hammer_03.ogg', 0.5, { at: 0.16, pan: 0.25 }),
    l('metal/hammer_04.ogg', 0.6, { at: 0.32, pan: -0.2 }),
    kit('mechanical-ratchet-light', 0.35, { at: 0.42, seconds: 0.4 }),
    kit('shimmer-medium-soft', 0.13, { at: 0.35, speed: 0.8 }),
  ]),
  [AbilityId.Overclock]: cast(
    1.2,
    'lightning',
    [
      kit('mechanical-switch-heavy', 0.5),
      kit('riser-1s-strong', 0.5, { high: 130, seconds: 1, fadeIn: 0.05 }),
      spark(5.1, 0.45, { at: 0.08, seconds: 0.8, fadeIn: 0.2, pan: 0.3 }),
      l('scifi/engineCircular_001.mp3', 0.3, { at: 0.03, seconds: 1.1, speed: 1.3, fadeIn: 0.15 }),
    ],
    sub(70, 140, 0.8, 0.3),
  ),
  [AbilityId.Bombardment]: cast(1.1, 'flame', [
    bang('cannon_03', 0.5, { low: 1500, speed: 0.8 }),
    bang('cannon_05', 0.42, { at: 0.17, low: 1300, speed: 0.75, pan: 0.4 }),
    bang('cannon_04', 0.36, { at: 0.33, low: 1100, speed: 0.75, pan: -0.4 }),
    kit('faller-1s-soft', 0.36, { at: 0.15, seconds: 0.9, high: 200 }),
  ]),
  [AbilityId.SplitShot]: cast(0.85, 'orb', [
    l('medieval/Scythian Recurve Shoot.wav', 0.9, { from: 0.94, seconds: 0.4 }),
    l('medieval/English Longbow Shoot.wav', 0.6, { from: 0.8, at: 0.02, seconds: 0.35 }),
    ...[0.725, 1.445, 2.125].map((from, n) =>
      l('medieval/Scythian Recurve Heavy Arrow Pass.wav', 0.45, {
        from: from - 0.08,
        loose: true,
        fadeIn: 0.03,
        at: 0.05 + n * 0.035,
        seconds: 0.35,
        pan: (n - 1) * 0.6,
      }),
    ),
  ]),
  [AbilityId.BriarField]: cast(
    1.3,
    'venom',
    [
      l('metal/wood_cracking_01.ogg', 0.65, { speed: 0.75 }),
      l('metal/wood_cracking_03.ogg', 0.55, { at: 0.14, speed: 0.65, pan: 0.45 }),
      l('metal/wood_cracking_04.ogg', 0.5, { at: 0.3, speed: 0.7, pan: -0.45 }),
      l('metal/wood_squeak_02.ogg', 0.3, { at: 0.08, speed: 0.55 }),
      stones(1, 0.35, { at: 0.05 }),
    ],
    sub(82, 44, 0.45, 0.35),
  ),
  [AbilityId.Quarry]: cast(
    0.95,
    'orb',
    [
      punch(0, 0.55),
      punch(1, 0.4, { at: 0.16 }),
      kit('reverse-whoosh-short-soft', 0.4, { speed: 0.8 }),
      l('foley/drawKnife2.mp3', 0.35, { at: 0.05, seconds: 0.4 }),
      bell(0.12, { at: 0.16, speed: 1.4, seconds: 0.7 }),
    ],
    sub(82, 50, 0.25, 0.35),
  ),
  [AbilityId.Vault]: cast(0.95, 'frost', [
    kit('whoosh-medium-hard', 0.65),
    l('foley/cloth1.mp3', 0.4),
    l('medieval/Scythian Recurve Shoot.wav', 0.6, { from: 0.235, at: 0.12, seconds: 0.35 }),
    ice('2', 0.5, { at: 0.16 }),
    glass(1, 0.25, { at: 0.2, speed: 1.5, pan: 0.4 }),
  ]),
  [AbilityId.BloodPrice]: cast(
    1.15,
    'orb',
    [
      slime(11, 0.6, { speed: 0.8 }),
      kit('reverse-whoosh-medium-strong', 0.5, { speed: 0.95 }),
      punch(3, 0.55),
      punch(3, 0.4, { at: 0.24 }),
      l('rpg/creature_misc_02.ogg', 0.2, { speed: 0.5, low: 1400 }),
    ],
    sub(74, 42, 0.5, 0.5),
  ),
  [AbilityId.ShadeStep]: cast(0.75, 'orb', [
    kit('reverse-whoosh-short-strong', 0.5, { speed: 0.9, pan: -0.4 }),
    air(0.45, { seconds: 0.6, speed: 0.6, fadeIn: 0.03 }),
    swing('dagger', 0, 0.6, { at: 0.12, pan: 0.4 }),
    l('foley/knifeSlice.mp3', 0.3, { from: 0.1, loose: true, at: 0.14, seconds: 0.3 }),
  ]),
  [AbilityId.GraveChill]: cast(
    1.45,
    'frost',
    [
      l('sfx/bell_01.ogg', 0.35, { speed: 0.5, seconds: 1.3 }),
      air(0.55, { seconds: 1.4, speed: 0.55, fadeIn: 0.12 }),
      ice('4', 0.45, { speed: 0.75 }),
      l('rpg/creature_misc_05.ogg', 0.2, { at: 0.06, speed: 0.45, low: 1500 }),
    ],
    sub(72, 40, 0.7, 0.4),
  ),
  [AbilityId.Harvest]: cast(
    1.05,
    'orb',
    [
      swing('heavy', 0, 0.7, { seconds: 0.5, speed: 0.65, pan: -0.3 }),
      l('foley/drawKnife3.mp3', 0.35, { at: 0.04, speed: 0.75, pan: 0.3 }),
      l('impact/impactSoft_heavy_002.mp3', 0.65, { at: 0.15 }),
      kit('reverse-whoosh-short-soft', 0.35, { at: 0.2, speed: 0.6 }),
    ],
    sub(86, 40, 0.35, 0.5, 0.15),
  ),
  [AbilityId.VenomFlask]: cast(1.15, 'venom', [
    l('sfx2/sfx100v2_glass_03.ogg', 0.6),
    slime(15, 0.65, { at: 0.05 }),
    l('slime/bubble_03.ogg', 0.35, { at: 0.18, pan: 0.4 }),
    l('slime/loop_bubbles_02.ogg', 0.3, { from: 0.4, loose: true, at: 0.2, seconds: 0.9, fadeIn: 0.1 }),
    l('sfx2/sfx100v2_air_03.ogg', 0.25, { at: 0.06, speed: 0.7, high: 600 }),
  ]),
  [AbilityId.FlashFire]: cast(
    1.25,
    'flame',
    [
      l('rpg/spell_fire_06.ogg', 0.75),
      l('sfx2/sfx100v2_air_02.ogg', 0.65, { speed: 0.6, seconds: 1.1 }),
      bang('cannon_05', 0.4, { low: 2500, speed: 0.8 }),
      crackle(0.32, { at: 0.1, seconds: 1.1, pan: 0.3 }),
      crackle(0.24, { from: 1.6, at: 0.2, seconds: 1, pan: -0.4 }),
    ],
    sub(94, 38, 0.45, 0.55),
  ),
  [AbilityId.StormVial]: cast(
    1.5,
    'lightning',
    [
      l('sfx2/sfx100v2_glass_05.ogg', 0.5),
      l('sfx/splash_01.ogg', 0.5, { at: 0.03 }),
      spark(4.93, 0.55, { at: 0.12, seconds: 0.6, pan: 0.35 }),
      spark(18.8, 0.4, { at: 0.25, seconds: 0.5, pan: -0.4 }),
      thunder(0.55, { at: 0.1, seconds: 1.4 }),
    ],
    sub(90, 36, 0.5, 0.4, 0.1),
  ),
  [AbilityId.Elixir]: cast(1.15, 'orb', [
    l('foley/metalPot1.mp3', 0.2, { speed: 1.4 }),
    l('sfx/plop_02.ogg', 0.5),
    l('slime/bubble_01.ogg', 0.45, { at: 0.1, pan: 0.3 }),
    l('spell/healing.ogg', 0.45, { from: 1, loose: true, at: 0.08, seconds: 1.05, fadeIn: 0.1 }),
    kit('shimmer-medium-soft', 0.15, { at: 0.12 }),
  ]),
  [AbilityId.Citadel]: cast(
    2,
    'orb',
    [
      l('impact/impactMining_002.mp3', 0.6, { high: 55 }),
      l('metal/metal_slam_01.ogg', 0.6, { speed: 0.6 }),
      l('sfx/gong_02.ogg', 0.5, { speed: 0.7, seconds: 1.9 }),
      stones(0, 0.35, { at: 0.1, pan: -0.45 }),
      stones(3, 0.3, { at: 0.22, pan: 0.45 }),
      l('scifi/forceField_000.mp3', 0.25, { at: 0.1, speed: 0.5, seconds: 1.6, fadeIn: 0.15 }),
    ],
    sub(70, 32, 1, 0.8),
    2,
  ),
  [AbilityId.FallingStar]: cast(
    0.95,
    'flame',
    [
      l('rpg/spell_fire_06.ogg', 0.5),
      ice('5', 0.35, { pan: 0.3 }),
      kit('faller-1s-strong', 0.5, { high: 120, seconds: 0.85 }),
      l('scifi/thrusterFire_001.mp3', 0.55, {
        from: 1,
        loose: true,
        at: 0.1,
        seconds: 0.8,
        fadeIn: 0.55,
        high: 80,
      }),
    ],
    sub(60, 90, 0.7, 0.3),
    2,
  ),
  [AbilityId.SkyBattery]: cast(
    1.5,
    'lightning',
    [
      kit('mechanical-lock-heavy', 0.45),
      l('scifi/engineCircular_003.mp3', 0.4, { seconds: 1.4, fadeIn: 0.2 }),
      kit('riser-1s-strong', 0.45, { high: 150, seconds: 1, fadeIn: 0.05 }),
      bang('cannon_02', 0.5, { at: 0.25, low: 1200, speed: 0.7 }),
      spark(5.1, 0.35, { at: 0.2, seconds: 0.9, fadeIn: 0.2, pan: -0.3 }),
    ],
    sub(72, 38, 0.9, 0.55),
    2,
  ),
  [AbilityId.WildHunt]: cast(
    1.7,
    'orb',
    [
      l('rpg/creature_roar_02.ogg', 0.5, { speed: 0.75, seconds: 1.4 }),
      kit('cinematic-drum-big', 0.45, { high: 55 }),
      l('medieval/Scythian Recurve Shoot.wav', 0.6, { from: 1.93, at: 0.08, seconds: 0.4, pan: -0.4 }),
      l('medieval/Scythian Recurve Shoot.wav', 0.55, { from: 2.98, at: 0.2, seconds: 0.4, pan: 0.4 }),
      kit('whoosh-slow-hard', 0.4, { at: 0.1 }),
    ],
    sub(80, 40, 0.6, 0.5),
    2,
  ),
  [AbilityId.NightParade]: cast(
    2,
    'orb',
    [
      l('sfx/bell_02.ogg', 0.4, { speed: 0.42, seconds: 1.8 }),
      kit('reverse-whoosh-medium-strong', 0.45, { speed: 0.6 }),
      l('rpg/creature_misc_05.ogg', 0.25, { at: 0.1, speed: 0.4, low: 1600, pan: -0.5 }),
      l('rpg/creature_misc_06.ogg', 0.25, { at: 0.35, speed: 0.4, low: 1600, pan: 0.5 }),
      air(0.4, { seconds: 1.8, speed: 0.5, fadeIn: 0.2 }),
      punch(0, 0.5),
    ],
    sub(66, 34, 1.1, 0.7),
    2,
  ),
  [AbilityId.Transmutation]: cast(
    1.8,
    'venom',
    [
      l('rpg/spell_fire_06.ogg', 0.6),
      ice('4', 0.5, { at: 0.16, pan: 0.45 }),
      slime(4, 0.5, { at: 0.32, pan: -0.45 }),
      spark(4.93, 0.6, { at: 0.46, seconds: 0.6 }),
      thunder(0.4, { at: 0.46, seconds: 1.2 }),
      kit('shimmer-long-soft', 0.14, { speed: 0.8 }),
    ],
    sub(86, 34, 0.9, 0.55),
    2,
  ),
};

/** General cues that can use a recording. The rest stay generated. */
export const cueRecipes: Record<string, Recipe> = {
  hit: {
    takes: 3,
    like: 'flesh',
    lift: -16,
    make: (i) =>
      clip(0.26, [punch(i, 0.8, { seconds: 0.22 }), l(`foley/cloth${i + 1}.mp3`, 0.2, { seconds: 0.2 })]),
  },
  shatter: {
    takes: 2,
    like: 'frost',
    lift: -9,
    make: (i) => clip(0.5, [ice(pick(['2', ''], i), 0.6, { speed: 1.15 }), glass(i, 0.5, { speed: 1.3 })]),
  },
  burst: { takes: 2, like: 'blast', lift: -7.5, make: (i) => clip(1, explosion(i, 1).layers.slice(0, 4)) },
  rifle: {
    takes: 3,
    like: 'burstRound',
    lift: -5.5,
    make: (i) =>
      clip(0.36, [gun(near.small[i], 0.9, { seconds: 0.3, drive: 1.4 }), punch(i, 0.3, { seconds: 0.12 })]),
  },
  blade: {
    takes: 3,
    like: 'sword',
    lift: -16.5,
    make: (i) => clip(0.36, [swing('sword', i, 0.9), l(`rpg/blade_0${i + 1}.ogg`, 0.25)]),
  },
  build: {
    takes: 2,
    like: 'wood',
    lift: -8,
    make: (i) =>
      clip(0.62, [
        l(`metal/wood_slam_0${i + 1}.ogg`, 0.7),
        l('metal/wood_hammer_01.ogg', 0.5, { at: 0.12 }),
        l('metal/hammer_03.ogg', 0.4, { at: 0.24 }),
        stones(i, 0.24, { at: 0.03 }),
      ]),
  },
  step: {
    takes: 5,
    like: 'flesh',
    lift: -19,
    make: (i) => clip(0.22, [l(`impact/footstep_concrete_00${i}.mp3`, 0.9, { seconds: 0.2 })]),
  },
  plank: {
    takes: 5,
    like: 'wood',
    lift: -12.5,
    make: (i) => clip(0.24, [l(`impact/footstep_wood_00${i}.mp3`, 0.9, { seconds: 0.22 })]),
  },
  land: {
    takes: 2,
    like: 'flesh',
    lift: -11,
    make: (i) =>
      clip(
        0.32,
        [
          l(`impact/impactSoft_heavy_00${i}.mp3`, 0.8),
          l(`impact/footstep_concrete_00${i + 2}.mp3`, 0.5),
          l(`foley/cloth${i + 2}.mp3`, 0.18),
        ],
        sub(96, 46, 0.12, 0.3),
      ),
  },
};
