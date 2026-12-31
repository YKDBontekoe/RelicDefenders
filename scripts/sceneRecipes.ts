import { DefenseId } from '../packages/content/ids';
import {
  air,
  bang,
  bell,
  boltShot,
  bowShot,
  clash,
  clip,
  crackle,
  explosion,
  glass,
  gun,
  ice,
  kit,
  l,
  latch,
  near,
  pick,
  punch,
  slime,
  spark,
  stones,
  sub,
  swing,
  wide,
  type Recipe,
} from './effectRecipes';

/** The report of each defense, heard from where it stands. Quick ones stay short and light. */
export const defenseRecipes: Record<number, Recipe> = {
  [DefenseId.IronWall]: {
    takes: 2,
    like: 'burstRound',
    lift: -9,
    make: (i) =>
      clip(0.55, [
        l(`impact/impactPlate_heavy_00${i + 1}.mp3`, 0.8, { speed: 0.85 }),
        l('metal/metal_slam_01.ogg', 0.5),
        clash([1, 6][i], 0.25, { speed: 0.7, seconds: 0.5 }),
      ]),
  },
  [DefenseId.SpikeTrench]: {
    takes: 3,
    like: 'burstRound',
    lift: -7,
    make: (i) =>
      clip(0.42, [
        l(`foley/drawKnife${i + 1}.mp3`, 0.7, { speed: 1.2, seconds: 0.3 }),
        l(`impact/impactMetal_medium_00${i}.mp3`, 0.6, { at: 0.03 }),
        clash([5, 2, 4][i], 0.3, { at: 0.04, speed: 1.15, seconds: 0.3 }),
        stones(i, 0.2, { at: 0.05, seconds: 0.3 }),
      ]),
  },
  [DefenseId.SiegeCannon]: {
    takes: 3,
    like: 'burstRound',
    lift: -2,
    make: (i) =>
      clip(
        1.1,
        [
          bang(pick(['cannon_02', 'cannon_04', 'cannon_05'], i), 0.95, { speed: 0.8, drive: 1.6 }),
          gun(pick(near.slug, i), 0.5, { speed: 0.75, seconds: 0.5 }),
          l('metal/metal_close_01.ogg', 0.22, { at: 0.32, speed: 0.8 }),
          l('rpg/chain_01.ogg', 0.1, { at: 0.36 }),
        ],
        sub(88, 34, 0.4, 0.5),
      ),
  },
  [DefenseId.RallyStandard]: {
    takes: 2,
    like: 'burstRound',
    lift: -14,
    make: (i) =>
      clip(0.6, [
        kit('cinematic-drum-big', 0.6, { seconds: 0.5, high: 70, speed: 1.3 }),
        l(`foley/cloth${i + 3}.mp3`, 0.5, { at: 0.02 }),
        kit('swish-soft', 0.4, { speed: 0.8 }),
      ]),
  },
  [DefenseId.FrostAura]: {
    takes: 3,
    like: 'burstRound',
    lift: -13,
    make: (i) =>
      clip(0.75, [
        ice(pick(['4', '5', '2'], i), 0.7, { seconds: 0.6 }),
        l(`impact/impactGlass_light_00${i}.mp3`, 0.3, { at: 0.03, speed: 1.2 }),
        air(0.3, { seconds: 0.7, high: 1500, fadeIn: 0.04 }),
      ]),
  },
  [DefenseId.LightningSpire]: {
    takes: 3,
    like: 'burstRound',
    lift: -4,
    make: (i) =>
      clip(0.7, [
        spark(pick([0.46, 4.92, 8.04], i), 0.8, { seconds: 0.45 }),
        kit('click-snap-firm', 0.6, { speed: 0.8, drive: 3 }),
        l('sfx2/sfx100v2_thunder_01.ogg', 0.4, { from: 0.75, loose: true, seconds: 0.65, speed: 1.4 }),
      ]),
  },
  [DefenseId.PrismBeam]: {
    takes: 3,
    like: 'burstRound',
    lift: -11,
    make: (i) =>
      clip(0.34, [
        l(`rpg/spell_fire_0${pick([1, 2, 6], i)}.ogg`, 0.6, {
          from: 0.1,
          loose: true,
          speed: 1.6,
          seconds: 0.32,
          fadeIn: 0.01,
        }),
        glass(i, 0.35, { speed: 1.7, seconds: 0.2 }),
        l(`scifi/forceField_00${i}.mp3`, 0.35, {
          from: 0.05,
          loose: true,
          speed: 2.1,
          seconds: 0.3,
          fadeIn: 0.01,
        }),
      ]),
  },
  [DefenseId.GravityWell]: {
    takes: 2,
    like: 'burstRound',
    lift: -11,
    make: (i) =>
      clip(
        1.05,
        [
          kit(pick(['reverse-whoosh-medium-strong', 'reverse-whoosh-medium-soft'], i), 0.7, {
            from: 0.25,
            loose: true,
            speed: 0.75,
            seconds: 0.65,
            fadeIn: 0.05,
          }),
          l(`scifi/forceField_00${i}.mp3`, 0.5, { speed: 0.6, seconds: 1, fadeIn: 0.03 }),
          stones(i, 0.25, { at: 0.45, speed: 0.8, seconds: 0.5 }),
        ],
        sub(48, 86, 0.8, 0.4),
      ),
  },
  [DefenseId.BoltTurret]: {
    takes: 3,
    like: 'burstRound',
    lift: -8,
    make: (i) =>
      clip(0.28, [
        l('medieval/Crossbow Shoot.wav', 0.8, { from: boltShot[i], seconds: 0.24, speed: 1.25 }),
        latch(0.35, { at: 0.07, speed: 1.2 }),
        l(`impact/impactWood_light_00${i}.mp3`, 0.4, { seconds: 0.12 }),
      ]),
  },
  [DefenseId.DroneNest]: {
    takes: 3,
    like: 'burstRound',
    lift: -8,
    make: (i) =>
      clip(0.36, [
        spark(pick([11.4, 13.28, 4.92], i), 0.55, { seconds: 0.22, speed: 1.5 }),
        l('metal/metal_spring_02.ogg', 0.4, { speed: 1.4, seconds: 0.2 }),
        kit('whoosh-fast-soft', 0.6, { from: 0.05, loose: true, speed: 1.3, seconds: 0.15 }),
      ]),
  },
  [DefenseId.Mortar]: {
    takes: 2,
    like: 'burstRound',
    lift: -4,
    make: (i) =>
      clip(
        0.8,
        [
          bang(pick(['cannon_03', 'cannon_01'], i), 0.8, { speed: 1.1, low: 1700 }),
          l(`foley/metalPot${i + 1}.mp3`, 0.35, { speed: 0.7, seconds: 0.4 }),
          kit('whoosh-medium-soft', 0.4, { from: 0.1, loose: true, at: 0.05, speed: 0.9, fadeIn: 0.04 }),
        ],
        sub(118, 52, 0.25, 0.6),
      ),
  },
  [DefenseId.RepairStation]: {
    takes: 3,
    like: 'burstRound',
    lift: -12,
    make: (i) =>
      clip(0.75, [
        kit('mechanical-ratchet-heavy', 0.5, { seconds: 0.3 }),
        l(`metal/hammer_0${i + 1}.ogg`, 0.6, { at: 0.24 }),
        kit('shimmer-short-soft', 0.35, { at: 0.26 }),
      ]),
  },
  [DefenseId.Ballista]: {
    takes: 3,
    like: 'burstRound',
    lift: -4,
    make: (i) =>
      clip(
        0.7,
        [
          l('medieval/Crossbow Shoot.wav', 0.9, { from: boltShot[i], seconds: 0.45, speed: 0.68 }),
          l(`metal/wood_slam_0${i + 1}.ogg`, 0.6, { speed: 0.9 }),
          l('medieval/Scythian Recurve Shoot.wav', 0.4, { from: bowShot[0], seconds: 0.4, speed: 0.7 }),
          l('metal/wood_squeak_01.ogg', 0.12, { at: 0.24, speed: 0.7 }),
        ],
        sub(104, 56, 0.16, 0.35),
      ),
  },
  [DefenseId.Snare]: {
    takes: 2,
    like: 'burstRound',
    lift: -7,
    make: (i) =>
      clip(0.55, [
        l('metal/metal_slam_01.ogg', 0.6, { speed: 1.3 }),
        clash([3, 9][i], 0.4, { speed: 0.85, seconds: 0.3 }),
        l(`rpg/chain_0${i + 1}.ogg`, 0.5, { at: 0.04 }),
        l('foley/dropLeather.mp3', 0.3, { at: 0.03 }),
      ]),
  },
  [DefenseId.CeilingVolley]: {
    takes: 2,
    like: 'burstRound',
    lift: -7,
    make: (i) =>
      clip(
        0.55,
        [0, 0.045, 0.1, 0.17].map((at, n) =>
          l('medieval/Scythian Recurve Shoot.wav', 0.8 - n * 0.13, {
            from: pick(bowShot, n + i),
            at,
            seconds: 0.35,
            speed: 1.1 + n * 0.06,
          }),
        ),
      ),
  },
  [DefenseId.Decoy]: {
    takes: 2,
    like: 'burstRound',
    lift: -10,
    make: (i) =>
      clip(0.65, [
        l(`impact/impactTin_medium_00${i}.mp3`, 0.6),
        l(`impact/impactTin_medium_00${i + 2}.mp3`, 0.5, { at: 0.16, speed: 1.1 }),
        l(`impact/impactWood_light_00${i}.mp3`, 0.5, { at: 0.08 }),
        l(`impact/impactWood_light_00${i + 2}.mp3`, 0.4, { at: 0.24 }),
      ]),
  },
  [DefenseId.BoneGuard]: {
    takes: 3,
    like: 'burstRound',
    lift: -9,
    make: (i) =>
      clip(0.5, [
        swing('heavy', i, 0.6),
        l(`impact/impactWood_light_00${i}.mp3`, 0.7, { at: 0.08, speed: 1.3 }),
        l(`impact/impactWood_light_00${i + 1}.mp3`, 0.5, { at: 0.13, speed: 1.5 }),
        punch(i, 0.6, { at: 0.08, seconds: 0.18 }),
      ]),
  },
  [DefenseId.SoulLantern]: {
    takes: 2,
    like: 'burstRound',
    lift: -13,
    make: (i) =>
      clip(0.95, [
        l('spell/teleport.ogg', 0.6, {
          from: [1.1, 3.2][i],
          loose: true,
          seconds: 0.9,
          speed: 0.8,
          fadeIn: 0.03,
        }),
        l('foley/creak3.mp3', 0.2, { speed: 0.6 }),
        l('rpg/chain_02.ogg', 0.15),
        kit('shimmer-short-soft', 0.3, { at: 0.05, speed: 0.6 }),
      ]),
  },
  [DefenseId.GraveGate]: {
    takes: 2,
    like: 'burstRound',
    lift: -10,
    make: (i) =>
      clip(
        1.05,
        [
          l('rpg/item_stone_01.ogg', 0.6, { from: 0.17, speed: 0.7 }),
          stones(i + 1, 0.4, { speed: 0.7, seconds: 0.8 }),
          l(`rpg/creature_roar_0${i + 2}.ogg`, 0.5, { from: 0.05, speed: 0.75, seconds: 0.9, high: 120 }),
          air(0.2, { seconds: 0.9, fadeIn: 0.05 }),
        ],
        sub(70, 38, 0.5, 0.35),
      ),
  },
  [DefenseId.SpectralBlades]: {
    takes: 3,
    like: 'burstRound',
    lift: -13,
    make: (i) =>
      clip(0.42, [
        swing('dagger', i, 0.8, { seconds: 0.3 }),
        swing('dagger', i + 1, 0.6, { at: 0.1, seconds: 0.3, speed: 1.15 }),
        l(`foley/knifeSlice${pick(['', '2'], i)}.mp3`, 0.4, { seconds: 0.35, speed: 1.2 }),
      ]),
  },
  [DefenseId.PoisonVent]: {
    takes: 2,
    like: 'burstRound',
    lift: -12,
    make: (i) =>
      clip(0.95, [
        l('sfx2/sfx100v2_air_02.ogg', 0.7, { loose: true, seconds: 0.85, low: 5200, speed: 0.8 }),
        l(`slime/bubble_0${i + 1}.ogg`, 0.5, { at: 0.05, speed: 0.8 }),
        slime(pick([4, 7], i), 0.3),
      ]),
  },
  [DefenseId.FlameJet]: {
    takes: 3,
    like: 'burstRound',
    lift: -12,
    make: (i) =>
      clip(0.6, [
        l(`rpg/spell_fire_0${pick([2, 1, 6], i)}.ogg`, 0.8, {
          from: pick([0.07, 0.08, 0], i),
          loose: true,
          seconds: 0.55,
          speed: 1.1,
          fadeIn: 0.01,
        }),
        l('rpg/spell_fire_07.ogg', 0.5, { from: 0.1, loose: true, seconds: 0.4 }),
        crackle(0.25, { seconds: 0.55 }),
      ]),
  },
  [DefenseId.AcidBath]: {
    takes: 2,
    like: 'burstRound',
    lift: -9,
    make: (i) =>
      clip(0.85, [
        l(`slime/splash_0${[2, 5][i]}.ogg`, 0.6, { speed: 0.85, seconds: 0.6 }),
        l(`slime/bubble_0${[3, 1][i]}.ogg`, 0.6, { at: 0.1 }),
        l('sfx2/sfx100v2_air_02.ogg', 0.35, { loose: true, seconds: 0.75, high: 2500, fadeIn: 0.05 }),
      ]),
  },
  // The room adds the shared blast. This is the plate giving way under a foot.
  [DefenseId.VolatileMine]: {
    takes: 2,
    like: 'burstRound',
    lift: -3,
    make: (i) =>
      clip(0.6, [
        latch(0.7, { speed: 0.8 }),
        bang(pick(['bang_03', 'bang_07'], i), 0.8, { at: 0.04 }),
        l(`metal/metal_sheet_0${i + 4}.ogg`, 0.4, { at: 0.06 }),
        stones(i, 0.3, { at: 0.12, seconds: 0.45 }),
      ]),
  },
};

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
  heavy: {
    takes: 2,
    like: -13,
    make: (i) =>
      clip(0.8, [
        bang(pick(['cannon_02', 'cannon_04'], i), 0.8),
        gun(pick(near.shotgun, i), 0.6, { seconds: 0.5 }),
      ]),
  },
  click: {
    takes: 3,
    like: -40,
    make: (i) =>
      clip(0.1, [
        kit('click-snap-soft', 0.8, { speed: 1 + i * 0.06 }),
        l(`foley/bookPlace${i + 1}.mp3`, 0.4, { seconds: 0.08, speed: 1.4 }),
      ]),
  },
  footpad: {
    takes: 5,
    like: -36,
    make: (i) => clip(0.24, [l(`impact/footstep_carpet_00${i}.mp3`, 0.9, { seconds: 0.22 })]),
  },
  water: {
    takes: 3,
    like: -30,
    make: (i) =>
      clip(0.36, [
        l(`sfx2/sfx100v2_footstep_wet_0${i + 1}.ogg`, 0.8),
        l(`slime/splash_${['09', '10', '12'][i]}.ogg`, 0.35, { at: 0.02 }),
      ]),
  },
  metal: {
    takes: 4,
    like: -26,
    make: (i) =>
      clip(0.3, [
        l(`impact/impactPlate_light_00${i}.mp3`, 0.8),
        l(`impact/impactMetal_light_00${i}.mp3`, 0.4),
      ]),
  },
  leap: {
    takes: 2,
    like: -33,
    make: (i) =>
      clip(0.34, [
        l(`impact/footstep_concrete_00${i}.mp3`, 0.7, { seconds: 0.12 }),
        l(`foley/cloth${[2, 4][i]}.mp3`, 0.5, { at: 0.02 }),
        kit('swish-soft', 0.6, { at: 0.02 }),
      ]),
  },
  flip: {
    takes: 2,
    like: -34,
    make: (i) =>
      clip(0.36, [
        kit(pick(['whoosh-fast-soft', 'whoosh-fast-medium'], i), 0.8, { from: 0.04, loose: true }),
        l(`foley/cloth${[4, 1][i]}.mp3`, 0.5, { at: 0.05 }),
      ]),
  },
  slide: {
    takes: 3,
    like: -26,
    make: (i) =>
      clip(0.5, [
        l(`sfx2/sfx100v2_stones_0${i + 1}.ogg`, 0.6, { speed: 0.85, seconds: 0.45 }),
        kit('foley-fabric-slide', 0.6, { seconds: 0.45 }),
        air(0.35, { seconds: 0.45, low: 3500, fadeIn: 0.02 }),
      ]),
  },
  dash: {
    takes: 3,
    like: -27,
    make: (i) =>
      clip(0.4, [
        kit(pick(['whoosh-fast-hard', 'whoosh-fast-medium', 'whoosh-medium-hard'], i), 0.9, {
          from: pick([0.05, 0.04, 0.12], i),
          loose: true,
        }),
        l(`foley/cloth${i + 1}.mp3`, 0.45),
        punch(i, 0.2, { seconds: 0.1, low: 500 }),
      ]),
  },
  wind: {
    takes: 2,
    like: -31,
    make: (i) =>
      clip(0.6, [
        kit(pick(['whoosh-medium-medium', 'whoosh-medium-soft'], i), 0.9, { from: 0.08, loose: true }),
        l('sfx2/sfx100v2_air_03.ogg', 0.3, { at: 0.04 }),
      ]),
  },
  magic: {
    takes: 3,
    like: -22,
    make: (i) =>
      clip(0.6, [
        l(`rpg/spell_0${(i % 2) + 1}.ogg`, 0.7),
        l(`scifi/forceField_00${i}.mp3`, 0.4, { speed: 1.4, seconds: 0.5 }),
        kit('shimmer-short-soft', 0.3, { at: 0.03, speed: 1 + i * 0.12 }),
      ]),
  },
  restore: {
    takes: 2,
    like: -21,
    make: (i) =>
      wide(1.1, [
        kit('shimmer-medium-soft', 0.7, { speed: [1, 1.12][i] }),
        l('spell/healing.ogg', 0.5, { from: 11.58, loose: true, seconds: 1, speed: 1.2, fadeIn: 0.04 }),
        kit('appear-dissolve', 0.25, { loose: true, pan: 0.4 }),
      ]),
  },
  // Danger cues start hard and sit apart from weapons, so they carry through a fight.
  telegraph: {
    takes: 2,
    like: -20,
    make: (i) =>
      clip(0.6, [
        l(`impact/impactBell_heavy_00${[0, 3][i]}.mp3`, 0.8, { speed: 1.15 }),
        kit('reverse-whoosh-short-strong', 0.7, { from: 0.14, loose: true, speed: 0.6, seconds: 0.36 }),
        clash([1, 7][i], 0.3, { speed: 0.6, seconds: 0.45 }),
      ]),
  },
  warning: {
    takes: 1,
    like: -15,
    make: () =>
      wide(1.5, [
        bell(0.8, { speed: 1.2 }),
        bell(0.7, { at: 0.32, speed: 1.2 }),
        l('sfx/gong_02.ogg', 0.5),
        l('rpg/creature_roar_01.ogg', 0.45, { speed: 0.5, low: 1100, seconds: 1.2, fadeIn: 0.05 }),
        kit('cinematic-drum-big', 0.4, { high: 60, seconds: 0.8 }),
      ]),
  },
  signal: {
    takes: 2,
    like: -29,
    make: (i) =>
      clip(0.5, [
        kit('tone-ding-mid', 0.7, { speed: [1.1, 1.24][i], seconds: 0.45 }),
        l('impact/impactWood_light_001.mp3', 0.4),
      ]),
  },
  treasure: {
    takes: 3,
    like: -25,
    make: (i) =>
      wide(0.85, [
        kit('shimmer-medium-sparkle', 0.5, { pan: 0.3 }),
        l(`rpg/item_coins_0${i + 1}.ogg`, 0.5, { pan: -0.3 }),
        l(`impact/impactGlass_light_00${i}.mp3`, 0.4, { speed: 1.4 }),
      ]),
  },
  seal: {
    takes: 1,
    like: -27,
    make: () =>
      wide(1.3, [
        l('rpg/item_stone_01.ogg', 0.6, { from: 0.17, speed: 0.6 }),
        l('rpg/lock_01.ogg', 0.5, { at: 0.08, speed: 0.8, pan: 0.2 }),
        l('scifi/forceField_001.mp3', 0.5, { speed: 0.7, seconds: 1.2, fadeIn: 0.06 }),
        stones(1, 0.3, { at: 0.12, speed: 0.8, pan: -0.4 }),
      ]),
  },
  crack: {
    takes: 2,
    like: -26,
    make: (i) =>
      wide(
        0.8,
        [
          l(`impact/impactMining_00${i}.mp3`, 0.8),
          glass(i + 1, 0.5, { at: 0.02, pan: 0.3 }),
          ice(pick(['2', '4'], i), 0.4, { at: 0.03, pan: -0.3 }),
          stones(i, 0.35, { at: 0.12 }),
        ],
        sub(80, 40, 0.3, 0.35),
      ),
  },
  reveal: {
    takes: 1,
    like: -20,
    make: () =>
      wide(1.9, [
        kit('shimmer-long-bright', 0.7),
        bell(0.45, { speed: 1.5 }),
        kit('shimmer-long-sparkle', 0.3, { at: 0.06, pan: 0.4 }),
        l('rpg/item_gem_04.ogg', 0.3, { at: 0.05, pan: -0.4 }),
      ]),
  },
  bell: {
    takes: 1,
    like: -20,
    make: () =>
      wide(3, [
        bell(0.8, { speed: 0.62 }),
        l('sfx/gong_01.ogg', 0.45, { speed: 0.5, pan: 0.3 }),
        l('impact/impactBell_heavy_000.mp3', 0.3, { speed: 0.9, pan: -0.3 }),
      ]),
  },
  passage: {
    takes: 1,
    like: -38,
    make: () =>
      wide(1.1, [
        kit('whoosh-slow-medium', 0.8, { from: 0.18, loose: true, seconds: 0.8 }),
        l('spell/teleport.ogg', 0.4, { from: 3.2, loose: true, seconds: 1, fadeIn: 0.05, pan: 0.3 }),
        kit('shimmer-medium-soft', 0.25, { at: 0.2, pan: -0.3 }),
      ]),
  },
  // Work and scenery around headquarters and the villages.
  hammer: {
    takes: 3,
    like: -27,
    make: (i) =>
      clip(0.75, [
        l(`metal/hammer_0${i + 1}.ogg`, 0.6),
        l(`impact/impactMetal_medium_00${i}.mp3`, 0.7),
        bell(0.35, { speed: 1.9, seconds: 0.7 }),
      ]),
  },
  basket: {
    takes: 2,
    like: -34,
    make: (i) =>
      clip(0.5, [
        l(`rpg/item_wood_0${i + 1}.ogg`, 0.7),
        l('foley/creak3.mp3', 0.35, { at: 0.08 }),
        l(`foley/cloth${i + 3}.mp3`, 0.3),
      ]),
  },
  foliage: {
    takes: 3,
    like: -35,
    make: (i) =>
      clip(0.6, [
        l(`impact/footstep_grass_00${i}.mp3`, 0.7),
        l(`impact/footstep_grass_00${i + 1}.mp3`, 0.6, { at: 0.17 }),
        l(`foley/bookFlip${pick([2, 3], i)}.mp3`, 0.2, { at: 0.08, speed: 1.2 }),
      ]),
  },
  lantern: {
    takes: 2,
    like: -36,
    make: (i) =>
      clip(0.45, [
        l(`metal/keys_0${i + 2}.ogg`, 0.6),
        l('foley/metalClick.mp3', 0.4, { from: 0.1, at: 0.05 }),
        l(`sfx/glass_0${i + 1}.ogg`, 0.2, { at: 0.1 }),
      ]),
  },
  quench: {
    takes: 2,
    like: -28,
    make: (i) =>
      clip(1, [
        l(`slime/splash_0${[6, 8][i]}.ogg`, 0.6),
        l('sfx2/sfx100v2_air_02.ogg', 0.7, { at: 0.04, loose: true, seconds: 0.9, fadeIn: 0.03 }),
      ]),
  },
  page: {
    takes: 2,
    like: -34,
    make: (i) =>
      clip(0.62, [
        kit('props-page-turn', 0.7),
        l(`foley/bookFlip${i + 2}.mp3`, 0.4, { at: 0.1 }),
        l('foley/bookPlace2.mp3', 0.4, { at: 0.36 }),
      ]),
  },
  paddle: {
    takes: 2,
    like: -28,
    make: (i) =>
      clip(0.95, [
        l(`slime/splash_${['05', '11'][i]}.ogg`, 0.7, { speed: 0.9 }),
        l('metal/wood_hit_04.ogg', 0.35, { speed: 0.8 }),
        l('foley/creak1.mp3', 0.2, { at: 0.2, speed: 0.7 }),
      ]),
  },
  ripple: {
    takes: 3,
    like: -37,
    make: (i) =>
      clip(0.7, [
        l(`slime/bubble_0${i + 1}.ogg`, 0.5),
        l('slime/loop_water_01.ogg', 0.6, {
          from: [0.2, 1, 2.1][i],
          loose: true,
          seconds: 0.65,
          fadeIn: 0.05,
        }),
      ]),
  },
  wing: {
    takes: 2,
    like: -39,
    make: (i) =>
      clip(
        0.6,
        [0, 0.14, 0.29].flatMap((at, n) => [
          kit('swish-soft', 0.6 - n * 0.1, { at, speed: 1 + ((n + i) % 3) * 0.08 }),
          l('foley/cloth2.mp3', 0.4 - n * 0.08, { at, speed: 1.5, seconds: 0.14 }),
        ]),
      ),
  },
  applause: {
    takes: 3,
    like: -36,
    make: (i) => clip(0.2, [kit(pick(['click-clap-firm', 'click-clap-medium', 'click-clap-soft'], i), 0.9)]),
  },
  // Moving parts of the battlefields, gates and drawbridges.
  windlass: {
    takes: 1,
    like: -27,
    make: () =>
      wide(1.3, [
        kit('mechanical-ratchet-heavy', 0.6),
        kit('mechanical-ratchet-heavy', 0.5, { at: 0.5, speed: 0.9 }),
        l('rpg/chain_03.ogg', 0.45, { pan: 0.3 }),
        l('rpg/chain_01.ogg', 0.4, { at: 0.55, speed: 0.85, pan: -0.3 }),
        l('foley/creak2.mp3', 0.45, { speed: 0.6 }),
        l('metal/wood_slam_02.ogg', 0.6, { at: 0.85, speed: 0.8 }),
      ]),
  },
  clasp: {
    takes: 2,
    like: -22,
    make: (i) =>
      clip(0.6, [
        l(`foley/doorClose_${[4, 2][i]}.mp3`, 0.8),
        l('metal/metal_slam_01.ogg', 0.5),
        kit('mechanical-lock-heavy', 0.4, { at: 0.06 }),
      ]),
  },
  landslide: {
    takes: 1,
    like: -23,
    make: () =>
      wide(
        1.5,
        [
          l('scifi/lowFrequency_explosion_000.mp3', 0.5, { seconds: 1.2, high: 50 }),
          l('impact/impactMining_002.mp3', 0.6, { speed: 0.7 }),
          ...[0, 0.13, 0.28, 0.46, 0.66].map((at, n) =>
            stones(n, 0.6 - n * 0.07, { at, speed: 0.6 + n * 0.06, pan: n % 2 ? 0.4 : -0.4 }),
          ),
        ],
        sub(66, 30, 0.7, 0.4),
      ),
  },
  fissure: {
    takes: 1,
    like: -23,
    make: () =>
      wide(1.2, [
        l('impact/impactMining_004.mp3', 0.7),
        l('metal/wood_cracking_03.ogg', 0.4, { speed: 0.6, pan: -0.3 }),
        ...[0.1, 0.25, 0.42].map((at, n) => stones(n + 1, 0.45, { at, speed: 0.8, pan: n % 2 ? 0.4 : -0.4 })),
        crackle(0.3, { at: 0.1, seconds: 1 }),
      ]),
  },
  creak: {
    takes: 2,
    like: -24,
    make: (i) =>
      wide(0.95, [
        l(`foley/creak${[2, 1][i]}.mp3`, 0.8, { speed: 0.7 }),
        l('foley/doorOpen_1.mp3', 0.6, { speed: 0.85, pan: 0.2 }),
        l(`metal/wood_slam_0${i + 3}.ogg`, 0.5, { at: 0.48 }),
      ]),
  },
  sluice: {
    takes: 1,
    like: -22,
    make: () =>
      wide(1.5, [
        l('slime/splash_11.ogg', 0.7, { speed: 0.8, pan: -0.2 }),
        l('sfx2/sfx100v2_loop_water_02.ogg', 0.7, { from: 1.5, loose: true, seconds: 1.45, fadeIn: 0.06 }),
        l('slime/splash_05.ogg', 0.5, { at: 0.3, pan: 0.3 }),
        l('metal/metal_open_01.ogg', 0.3),
      ]),
  },
};
