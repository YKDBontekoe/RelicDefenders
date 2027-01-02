import type { MenuCue } from '../apps/client/play/menuSound';
import { clip, l, pick, wide, type Recipe } from './effectRecipes';

/** Menu sounds use things a hero would handle: pages, leather, buckles, coins, an anvil and small bells.
 * The ones heard most often are the quietest. */
const bell = (speed: number, gain: number, at = 0, pan = 0) =>
  l('impact/impactBell_heavy_001.mp3', gain, { speed, at, pan, high: 500, seconds: 0.9 });
export const menuRecipes: Record<MenuCue, Recipe> = {
  open: {
    takes: 3,
    like: -39,
    make: (i) =>
      clip(0.34, [
        l(`foley/bookFlip${i + 1}.mp3`, 0.8, { seconds: 0.32, speed: 1.15 }),
        l('foley/cloth1.mp3', 0.2, { seconds: 0.2 }),
      ]),
  },
  back: {
    takes: 2,
    like: -40,
    make: (i) =>
      clip(0.18, [
        l(`foley/bookPlace${i + 2}.mp3`, 0.8, { speed: 0.9, low: 2600, seconds: 0.17 }),
        l(`impact/footstep_carpet_00${i}.mp3`, 0.35, { seconds: 0.14 }),
      ]),
  },
  select: {
    takes: 3,
    like: -42,
    make: (i) =>
      clip(0.09, [
        l(`impact/impactWood_light_00${i}.mp3`, 0.7, { speed: 1.7, seconds: 0.08 }),
        l('foley/metalClick.mp3', 0.25, { speed: 1.5, seconds: 0.06 }),
      ]),
  },
  equip: {
    takes: 3,
    like: -32,
    make: (i) =>
      clip(0.48, [
        l(`foley/${pick(['beltHandle1', 'handleSmallLeather', 'beltHandle2'], i)}.mp3`, 0.7, {
          seconds: 0.4,
        }),
        l('foley/metalLatch.mp3', 0.6, { at: 0.13, seconds: 0.3, speed: 1 + i * 0.05 }),
        l(`impact/impactMetal_light_00${i}.mp3`, 0.3, { at: 0.14, seconds: 0.3 }),
      ]),
  },
  stow: {
    takes: 2,
    like: -36,
    make: (i) =>
      clip(0.38, [
        l(`foley/cloth${i + 2}.mp3`, 0.5, { seconds: 0.3 }),
        l('foley/dropLeather.mp3', 0.7, { at: 0.06, seconds: 0.3, speed: 1 + i * 0.08 }),
      ]),
  },
  slot: {
    takes: 3,
    like: -33,
    make: (i) =>
      clip(0.42, [
        l('foley/metalClick.mp3', 0.6, { seconds: 0.12 }),
        l(`impact/impactGlass_light_00${i}.mp3`, 0.6, { at: 0.04, speed: 1.3, seconds: 0.36 }),
      ]),
  },
  mark: {
    takes: 2,
    like: -38,
    make: (i) =>
      clip(0.18, [
        l('foley/metalClick.mp3', 0.7, { speed: 1 + i * 0.1, seconds: 0.14 }),
        l('foley/metalLatch.mp3', 0.25, { speed: 1.5, seconds: 0.15 }),
      ]),
  },
  confirm: {
    takes: 2,
    like: -35,
    make: (i) =>
      clip(0.3, [
        l('foley/bookClose.mp3', 0.7, { speed: 1 + i * 0.07, high: 180, seconds: 0.26 }),
        l(`impact/impactSoft_heavy_00${i}.mp3`, 0.45, { at: 0.01, high: 180, speed: 1.3, seconds: 0.18 }),
      ]),
  },
  coins: {
    takes: 2,
    like: -31,
    make: (i) =>
      clip(0.6, [
        l(`foley/${['handleCoins', 'handleCoins2'][i]}.mp3`, 0.9, { seconds: 0.56 }),
        l(`foley/handleSmallLeather${['', '2'][i]}.mp3`, 0.2, { seconds: 0.3 }),
      ]),
  },
  claim: {
    takes: 2,
    like: -28,
    make: (i) =>
      wide(1, [
        l(`foley/${['handleCoins2', 'handleCoins'][i]}.mp3`, 0.6, { pan: -0.3, seconds: 0.6 }),
        bell(2.2, 0.45, 0.06, 0.2),
        bell(2.94, 0.45, 0.19, -0.2),
      ]),
  },
  forge: {
    takes: 3,
    like: -29,
    make: (i) =>
      clip(0.62, [
        l(`impact/impactMetal_medium_00${i}.mp3`, 0.8, { high: 250, seconds: 0.4 }),
        l(`impact/impactMining_00${i}.mp3`, 0.35, { high: 250, seconds: 0.2 }),
        l(`impact/impactPlate_medium_00${i}.mp3`, 0.5, { at: 0.17, speed: 1.25, high: 250, seconds: 0.42 }),
      ]),
  },
  upgrade: {
    takes: 2,
    like: -28,
    make: (i) =>
      wide(1.2, [
        l(`impact/impactGlass_light_00${i}.mp3`, 0.3, { speed: 1.5, seconds: 0.4 }),
        bell(2.2, 0.4, 0, -0.3),
        bell(2.77, 0.4, 0.1),
        bell(3.3, 0.45, 0.2, 0.3),
      ]),
  },
  break: {
    takes: 2,
    like: -30,
    make: (i) =>
      clip(0.55, [
        l(`impact/impactPlate_heavy_00${i}.mp3`, 0.6, { seconds: 0.35 }),
        l(`foley/metalPot${i + 1}.mp3`, 0.4, { at: 0.07, speed: 1.2, seconds: 0.35 }),
        l(`impact/impactGlass_medium_00${i}.mp3`, 0.3, { at: 0.1, seconds: 0.4 }),
      ]),
  },
  deny: {
    takes: 2,
    like: -35,
    make: (i) =>
      clip(0.28, [
        l(`impact/impactWood_heavy_00${i}.mp3`, 0.8, { speed: 1.2, high: 200, low: 2600, seconds: 0.13 }),
        l(`impact/impactWood_heavy_00${i}.mp3`, 0.7, {
          at: 0.11,
          speed: 1,
          high: 200,
          low: 2200,
          seconds: 0.16,
        }),
      ]),
  },
};
