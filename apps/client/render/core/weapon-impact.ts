import { WeaponId } from '../../../../packages/content/ids';
import type { Impact } from '../../../../packages/content/impact';
import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { ease, glow, out, polar } from './combat-motion';
import { arcaneRune, contactMarks, eddy, fissure, gleam, leaf, prism, sliver, spark } from './combat-shapes';
import { element, infuse, lightning } from './elemental';
import { type V, PI, TAU, sin, cos, clamp } from './sculpt';

/** A folded silhouette on the actual contact, independent of the optional
 * spray of flecks. It holds still on reduced motion and fades in place. */
function imprint(pass: CombatBudget, info: Impact, p: V, k: number, r: number, alpha: number) {
  const mark = contactMarks[info.weapon];
  const age = pass.quiet ? 0.26 : k;
  const gain = alpha * ease(pass.quiet ? (0.4 - k) * 4.4 : (0.8 - k) * 2.75);
  const spread = r * (0.53 + 0.47 * out(age * 3.6));
  if (mark) {
    const size = mark.size * spread;
    const pose = pass.pose(...p, info.yaw, -info.pitch, mark.spin * age, size);
    pass.put(mark.mesh, pose, 0xffffff, gain * 0.91);
  } else if (info.weapon === WeaponId.SniperRifle) {
    for (let i = 0; i < 4; i++) {
      // The fracture runs along local +Z, while roll rotates the XY plane.
      // Aim the plane at the shot first, then map +Z to its rotated Y axis.
      const m = pass.pose(
        ...p,
        info.yaw,
        -info.pitch,
        (i * PI) / 2 + 0.63,
        0.33 * spread,
        (i % 2 ? 0.65 : 0.86) * spread,
        0.001,
      );
      for (let row = 0; row < 12; row += 4) {
        const y = m[row + 1];
        m[row + 1] = -m[row + 2];
        m[row + 2] = y;
      }
      pass.put(fissure, m, 0x92e5ff, gain);
    }
  }
}

/** A short secondary accent on the *confirmed* contact. A volley shares
 * one accent per victim. The primary strike still uses the surface palette. */
export function weaponImpact(
  pass: CombatBudget,
  info: Impact,
  p: V,
  f: Effect,
  k: number,
  r: number,
  tone: number,
  alpha: number,
) {
  if (k >= 0.84) return;
  imprint(pass, info, p, k, r, alpha);
  if (pass.quiet) return;
  const { weapon: id, yaw } = info;
  const power = ease((0.84 - k) * 2.87) * alpha;
  const size = r * (0.14 + 0.43 * k);
  const c = f.element ? tone : 0xffcd6b;
  const front = yaw + PI;
  switch (id) {
    default:
      ballisticImpact(pass, id, p, yaw, f.id, k, size, c, power);
      break;
    case WeaponId.Staff:
    case WeaponId.Wand:
      if (id === WeaponId.Wand)
        lightning(pass, p, polar(pass, p, yaw + PI / 2, size, 0.44), f.id, k, 0.012, 0xaf76ff, power, false);
      pass.put(
        arcaneRune,
        pass.pose(...p, yaw, 0, id === WeaponId.Staff ? 0.76 * k : -k, size),
        id === WeaponId.Wand ? 0xea93ff : 0x68ddff,
        power,
      );
      break;
    case WeaponId.Greatsword:
    case WeaponId.Hammer:
    case WeaponId.SwordAndShield:
      for (let i = -1; i <= 1; i++) {
        const a = yaw + (TAU * i) / 3;
        const q = polar(pass, p, a, size);
        pass.put(
          id === WeaponId.Hammer ? sliver : prism,
          pass.pose(...q, a, 1.28, 0, 0.049, id === WeaponId.Greatsword ? 0.26 : 0.14, 0.049),
          c,
          power,
          'debris',
        );
      }
      break;
    case WeaponId.DualDaggers:
    case WeaponId.Scythe:
      if (id === WeaponId.DualDaggers)
        pass.put(eddy, pass.pose(...p, front - k * 4, 1.1, 0, size * 1.23), 0xc078ff, power);
      else {
        const q = polar(pass, p, front + k * 1.79, size, k * 1.38);
        pass.put(arcaneRune, pass.pose(...q, yaw, 0, 0.14, 0.128), 0x75ffdb, power);
        glow(pass, q, 0.248, 0x55ffda, power);
      }
      break;
  }
  if (f.element && id !== WeaponId.RocketLauncher && id !== WeaponId.GrenadeLauncher && pass.level > 0)
    infuse(pass, element(f.element), p, f.id, clamp(k * 1.31), r * 0.59, power, 2);
}

function ballisticImpact(
  pass: CombatBudget,
  id: number,
  p: V,
  yaw: number,
  seed: number,
  k: number,
  size: number,
  c: number,
  power: number,
) {
  const front = yaw + PI;
  switch (id) {
    case WeaponId.AssaultRifle: // Two narrow hot slashes along the incoming line.
    case WeaponId.Minigun: {
      const rapid = id === WeaponId.Minigun;
      for (let i = 0; i < (rapid ? 3 : 2); i++) {
        const a = front + sin(i + seed) * (rapid ? 0.98 : 0.24);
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
    case WeaponId.Shotgun:
      for (let i = 0; i < 5; i++) {
        const a = front + (i - 2) * 0.51;
        const q = polar(pass, p, a, size, 0.183 * cos(i * 2.39));
        pass.put(gleam, pass.billboard(...q, 0.082), c, power);
      }
      break;
    case WeaponId.Bow:
    case WeaponId.Crossbow:
      for (let i = -1; i <= 1; i++) {
        const q = polar(pass, p, front + 0.76 * i, size * 0.64, size * (0.92 - i * i));
        pass.put(
          id === WeaponId.Bow ? leaf : sliver,
          pass.pose(...q, yaw, k * 7.1, 0.72 * i, 0.034, 0.134, 0.023),
          id === WeaponId.Bow ? 0xffdf8d : 0xd08b4d,
          power,
        );
      }
      break;
  }
}
