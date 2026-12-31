import type { Bed, Call } from '../apps/client/play/surroundings';
import type { Clip, Layer } from './effectMixer';
import { bang, bell, ice, kit, l, stones, wide } from './effectRecipes';

/** A long recording inside a loop. Every layer is levelled first, so `gain` in decibels is its
 * loudness against the others. */
export interface Strand {
  file: string;
  from: number;
  gain: number;
  speed?: number;
  low?: number;
  high?: number;
}
const s = (file: string, from: number, gain: number, options: Partial<Strand> = {}): Strand => ({
  file,
  from,
  gain,
  ...options,
});
const breeze = (gain: number) => s('commons/wind-in-trees.ogg', 30, gain, { low: 3500 });

/** Files live in `.data/effects`, in the folders named by assets/places.json. */
export const bedRecipes: Record<Bed, readonly Strand[]> = {
  meadow: [s('nature/birds.ogg', 60, 0, { high: 300 }), breeze(-5)],
  forest: [
    s('commons/quiet-forest.ogg', 4, 0),
    s('park/park_ambience_birds.wav', 325, -3, { high: 500 }),
    breeze(-3),
  ],
  river: [
    s('nature/stream.ogg', 194, 0, { low: 7000 }),
    s('commons/river-weir.ogg', 36, -8, { low: 1200 }),
    s('nature/birds.ogg', 60, -9, { high: 900 }),
  ],
  marsh: [
    s('park/park_ambience_river.wav', 455, 0),
    s('swamp/swamp.ogg', 165, 0),
    s('nature/crickets.ogg', 126, -12, { low: 6000 }),
  ],
  cave: [
    s('nature/wind.ogg', 90, 0, { speed: 0.6, low: 420 }),
    s('commons/river-weir.ogg', 30, -10, { speed: 0.8, low: 700 }),
  ],
  frost: [
    s('nature/wind.ogg', 198, 0, { high: 180 }),
    s('park/park_ambience_wind.wav', 112, -4, { speed: 1.3, high: 500 }),
  ],
  foundry: [
    s('hearth/fire.wav', 0, 0, { speed: 0.85 }),
    s('commons/hot-spring.ogg', 20, -4, { speed: 0.5, low: 700 }),
    s('commons/river-weir.ogg', 30, -8, { speed: 0.4, low: 260 }),
  ],
  isles: [s('nature/waves.ogg', 70, 0), s('nature/wind.ogg', 90, -5, { high: 200 })],
  highland: [
    s('park/park_ambience_wind.wav', 56, 0),
    breeze(-4),
    s('nature/birds.ogg', 112, -10, { high: 1500 }),
  ],
  observatory: [
    s('nature/wind.ogg', 60, 0, { speed: 0.5, low: 600 }),
    s('nature/wind.ogg', 200, -7, { speed: 0.7, high: 900, low: 2400 }),
  ],
  rift: [
    s('commons/river-weir.ogg', 20, 0, { speed: 0.3, low: 320 }),
    s('nature/wind.ogg', 200, -5, { speed: 0.35, high: 250, low: 1400 }),
    s('commons/hot-spring.ogg', 20, -8, { speed: 0.35, low: 900 }),
  ],
  night: [s('nature/crickets.ogg', 126, 0, { low: 7000 }), breeze(-7)],
  siegefield: [
    s('park/park_ambience_wind.wav', 100, 0),
    s('hearth/fire.wav', 0, -3),
    s('nature/storm.ogg', 270, -8, { low: 300 }),
  ],
  storm: [
    s('commons/light-rain-woods.ogg', 34, 0),
    s('nature/wind.ogg', 90, -3, { speed: 0.85 }),
    s('commons/rain-gutter.ogg', 20, -12),
  ],
  rain: [s('nature/rain.ogg', 154, 0), s('commons/light-rain-woods.ogg', 34, -5)],
  courtyard: [
    s('nature/birds.ogg', 112, 0, { high: 500 }),
    s('nature/stream.ogg', 194, -5, { low: 5000 }),
    s('hearth/fire.wav', 0, -5),
  ],
};

/** Send a sound into the distance: duller, and followed by its reflections. */
function far(seconds: number, layers: Layer[], low = 2600): Clip {
  const echo = (delay: number, gain: number, cut: number, pan: number) =>
    layers.map((layer) => ({
      ...layer,
      at: (layer.at ?? 0) + delay,
      gain: layer.gain * gain,
      low: Math.min(layer.low ?? low, cut),
      pan,
    }));
  return wide(seconds, [
    ...layers.map((layer) => ({ ...layer, low: Math.min(layer.low ?? low, low) })),
    ...echo(0.19, 0.34, low * 0.6, -0.6),
    ...echo(0.37, 0.24, low * 0.45, 0.7),
    ...echo(0.62, 0.14, low * 0.3, -0.3),
  ]);
}
const cut = (file: string, from: number, seconds: number, options: Partial<Layer> = {}) =>
  l(file, 0.8, { from, seconds, loose: true, fadeIn: 0.12, ...options });
const one = <T>(list: readonly T[], take: number) => list[take % list.length];

/** Level in decibels, and one clip per take. */
export const callRecipes: Record<Call, { like: number; make: (take: number) => Clip }> = {
  bird: {
    like: -19,
    make: (i) =>
      far(3, [cut('nature/birds.ogg', one([4.2, 13.2, 21, 35.6, 46], i), 1.9, { high: 1200 })], 9000),
  },
  owl: { like: -19, make: (i) => far(5.4, [cut(`animal/owl-${i + 1}.mp3`, 0.1, 4.6, { high: 180 })]) },
  wolf: {
    like: -20,
    make: (i) => far(5.8, [cut(`animal/wolf_howl-${i + 1}.mp3`, 0, 4.9, { high: 220 })], 1700),
  },
  marsh: {
    like: -21,
    make: (i) => far(3.6, [cut('swamp/swamp.ogg', one([39.8, 117.8, 181.8], i), 2.8, { high: 200 })], 5000),
  },
  drip: {
    like: -21,
    make: (i) => far(2.6, [cut(`animal/drip-${i + 1}.mp3`, one([4.1, 2.5, 3.5, 3.9], i), 0.9)], 6000),
  },
  gust: {
    like: -21,
    make: (i) =>
      wide(5.5, [cut('nature/wind.ogg', one([202.5, 217, 239.5], i), 5.4, { high: 120, fadeIn: 1.8 })]),
  },
  ice: {
    like: -20,
    make: (i) => far(3, [ice(one(['', '2', '4'], i), 0.8, { speed: 0.45, seconds: 2.2 })], 2200),
  },
  thunder: {
    like: -16,
    make: (i) =>
      wide(6.5, [
        i < 2
          ? cut('nature/storm.ogg', one([238, 278], i), 6.4, { low: 900, fadeIn: 0.4 })
          : cut('sfx2/sfx100v2_thunder_01.ogg', 0, 6.4, { speed: 0.7, low: 700, fadeIn: 0.1 }),
      ]),
  },
  creak: { like: -22, make: (i) => far(2.4, [l(`foley/creak${i + 1}.mp3`, 0.8, { speed: 0.6 })]) },
  chain: {
    like: -22,
    make: (i) =>
      far(2.6, [
        l(`rpg/chain_0${i + 1}.ogg`, 0.8, { speed: 0.6 }),
        l(`rpg/chain_0${((i + 1) % 3) + 1}.ogg`, 0.5, { speed: 0.55, at: 0.55 }),
      ]),
  },
  bell: { like: -21, make: (i) => far(5, [bell(0.8, { speed: one([0.5, 0.42], i), seconds: 4 })], 1600) },
  forge: {
    like: -22,
    make: (i) =>
      far(
        2.8,
        [0, 0.62, 1.24].map((at, n) =>
          l(`metal/hammer_0${((i + n) % 3) + 1}.ogg`, one([0.8, 0.6, 0.7], n), { at }),
        ),
        1900,
      ),
  },
  rumble: {
    like: -18,
    make: (i) =>
      wide(4.4, [
        kit(one(['bass-rumble-long', 'bass-rumble-medium'], i), 0.7, { low: 260, fadeIn: 0.5 }),
        stones(i, 0.4, { speed: 0.5, low: 700, at: 0.7 }),
        stones(i + 1, 0.25, { speed: 0.45, low: 600, at: 1.5, pan: 0.5 }),
      ]),
  },
  cannon: {
    like: -18,
    make: (i) => far(3.6, [bang(`cannon_0${i + 1}`, 0.8, { speed: 0.6, seconds: 2.4 })], 420),
  },
  rift: {
    like: -21,
    make: (i) =>
      far(
        4.4,
        [
          l('spell/teleport.ogg', 0.6, {
            speed: one([0.4, 0.3, 0.5], i),
            loose: true,
            reverse: i !== 1,
            seconds: 3,
            fadeIn: 0.6,
          }),
          bell(0.35, { speed: 0.35, at: 0.8, seconds: 2.4 }),
        ],
        1800,
      ),
  },
};
