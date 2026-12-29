import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { ease, glow, polar } from './combat-motion';
import { arcaneRune, eddy, fissure, gleam, leaf, prism, sliver, spark } from './combat-shapes';
import { element, infuse, lightning } from './elemental';
import { type V, PI, TAU, sin, cos, clamp } from './sculpt';

/** A short secondary accent on the *confirmed* contact. A volley shares
 * one accent per victim. The primary strike still uses the surface palette. */
export function weaponImpact(
  pass: CombatBudget,
  id: number,
  p: V,
  yaw: number,
  f: Effect,
  k: number,
  r: number,
  tone: number,
  alpha: number,
) {
  if (pass.quiet || k >= 0.84) return;
  const power = ease((0.84 - k) * 2.87) * alpha;
  const size = r * (0.14 + 0.43 * k);
  const c = f.element ? tone : 0xffcd6b;
  const front = yaw + PI;
  switch (id) {
    case 0: // Two narrow hot slashes along the incoming line.
    case 3: {
      const rapid = id === 3;
      for (let i = 0; i < (rapid ? 3 : 2); i++) {
        const a = front + sin(i + f.id) * (rapid ? 0.98 : 0.24);
        const q = polar(pass, p, a, size, i * 0.049);
        pass.put(
          spark,
          pass.pose(...q, a, 1.22 - 0.27 * i, 0, 0.011, size * (rapid ? 1.06 : 2.41), 0.011),
          rapid ? 0xff8226 : c,
          power,
        );
      }
      break;
    }
    case 1:
      for (let i = 0; i < 5; i++) {
        const a = front + (i - 2) * 0.51;
        const q = polar(pass, p, a, size, 0.183 * cos(i * 2.39));
        pass.put(gleam, pass.billboard(...q, 0.082), c, power);
      }
      break;
    case 2:
      for (let i = 0; i < 4; i++) {
        pass.put(
          fissure,
          pass.pose(...p, yaw, PI / 2, (PI * i) / 2 + 0.41, 0.18, 0.001, size * 1.94),
          0x92e5ff,
          power,
        );
      }
      break;
    case 5:
    case 6:
      for (let i = -1; i <= 1; i++) {
        const q = polar(pass, p, front + 0.76 * i, size * 0.64, size * (0.92 - i * i));
        pass.put(
          id === 5 ? leaf : sliver,
          pass.pose(...q, yaw, k * 7.1, 0.72 * i, 0.034, 0.134, 0.023),
          id === 5 ? 0xffdf8d : 0xd08b4d,
          power,
        );
      }
      break;
    case 7:
    case 8:
      if (id === 8)
        lightning(pass, p, polar(pass, p, yaw + PI / 2, size, 0.44), f.id, k, 0.012, 0xaf76ff, power, false);
      pass.put(
        arcaneRune,
        pass.pose(...p, yaw, 0, id === 7 ? 0.76 * k : -k, size),
        id === 8 ? 0xea93ff : 0x68ddff,
        power,
      );
      break;
    case 9:
    case 12:
    case 13:
      for (let i = -1; i <= 1; i++) {
        const a = yaw + (TAU * i) / 3;
        const q = polar(pass, p, a, size);
        pass.put(
          id === 12 ? sliver : prism,
          pass.pose(...q, a, 1.28, 0, 0.049, id === 9 ? 0.26 : 0.14, 0.049),
          c,
          power,
          'debris',
        );
      }
      break;
    case 10:
    case 11:
      if (id === 10) pass.put(eddy, pass.pose(...p, front - k * 4, 1.1, 0, size * 1.23), 0xc078ff, power);
      else {
        const q = polar(pass, p, front + k * 1.79, size, k * 1.38);
        pass.put(arcaneRune, pass.pose(...q, yaw, 0, 0.14, 0.128), 0x75ffdb, power);
        glow(pass, q, 0.248, 0x55ffda, power);
      }
      break;
  }
  if (f.element && id !== 4 && id !== 14 && pass.level > 0)
    infuse(pass, element(f.element), p, f.id, clamp(k * 1.31), r * 0.59, power, 2);
}
